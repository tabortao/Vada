//! 喝水 / 站立提醒服务（v2.32.0 / T-3126）
//!
//! 职责：
//! - 喝水提醒触发判定（纯函数 `should_fire`）
//! - 站立提醒触发判定（纯函数 `should_stand`，锚定最新一杯水）
//! - 今日 / 最近 N 天统计（纯函数 + DB 查询）
//! - 饮水记录写入
//!
//! ## 触达规则（D-169）
//! - 仅周一至周五、`[start, end)` 内、午休 `[lunch_start, lunch_end)` 外
//! - **首次提醒**固定为 `start + 5 分钟`（默认 09:05），与作息提醒的 09:00 错开
//! - 与作息时段（09:00 / 11:30 / 14:05 / 18:00）相差 ±3 分钟时顺延，
//!   避免右下角卡片与中上方作息卡片同时出现
//! - 间隔默认 30 分钟，`last_fired` 在弹窗前写入，忽略后需再等一个间隔
//! - 站立提醒：最新饮水记录 + `stand_delay_minutes`（默认 20）后触发，
//!   每条记录只提醒一次；落在午休 / 下班后不补弹

use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, TimeZone, Timelike, Weekday};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
};

use crate::db::entities::water_log::{ActiveModel as WaterLogActiveModel, Column, Entity};
use crate::db::models::settings::Settings;
use crate::db::models::water_log::{WaterDailyTotal, WaterLog, WaterTodaySummary};
use crate::utils::error::CmdResult;
use crate::utils::id::{new_uuid, now_iso};

/// 首次喝水提醒相对作息开始的偏移（分钟）：09:00 → 09:05
pub const FIRST_OFFSET_MINUTES: u32 = 5;

/// 与作息提醒冲突的判定半径（分钟）
pub const WORK_SLOT_COLLISION_MINUTES: u32 = 3;

/// 最近统计最多回看天数
pub const MAX_RECENT_DAYS: u32 = 31;

/// 喝水提醒运行配置（时间已换算为「当日分钟数」）
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WaterConfig {
    pub start: u32,
    pub end: u32,
    pub lunch_start: u32,
    pub lunch_end: u32,
    pub interval_minutes: u32,
    pub cup_ml: i32,
    pub stand_delay_minutes: u32,
    /// 作息提醒的四个时间点（已解析的），用于错峰
    pub work_slots: Vec<u32>,
}

/// 从 settings 构造配置
///
/// 返回 `None` 表示时间顺序非法（`start < lunch_start < lunch_end < end` 不成立），
/// 此时不触发任何提醒，仅记录一次 warn。
pub fn build_config(s: &Settings) -> Option<WaterConfig> {
    let parse = |raw: &str| {
        crate::services::work_reminder_service::parse_hhmm(raw).map(|(h, m)| h * 60 + m)
    };
    let (Some(start), Some(end), Some(lunch_start), Some(lunch_end)) = (
        parse(&s.water_start_time),
        parse(&s.water_end_time),
        parse(&s.water_lunch_start),
        parse(&s.water_lunch_end),
    ) else {
        tracing::warn!(
            start = %s.water_start_time,
            end = %s.water_end_time,
            lunch_start = %s.water_lunch_start,
            lunch_end = %s.water_lunch_end,
            "喝水提醒：时间格式非法，本次不触发"
        );
        return None;
    };
    if !(start < lunch_start && lunch_start < lunch_end && lunch_end <= end) {
        tracing::warn!(
            start,
            lunch_start,
            lunch_end,
            end,
            "喝水提醒：时间未按 上班 < 午休开始 < 午休结束 <= 下班 排列，本次不触发"
        );
        return None;
    }

    let work_slots = [
        &s.work_start_time,
        &s.work_lunch_time,
        &s.work_afternoon_time,
        &s.work_end_time,
    ]
    .iter()
    .filter_map(|raw| parse(raw))
    .collect();

    Some(WaterConfig {
        start,
        end,
        lunch_start,
        lunch_end,
        interval_minutes: s.water_interval_minutes.max(1),
        cup_ml: s.water_cup_ml,
        stand_delay_minutes: s.water_stand_delay_minutes.max(1),
        work_slots,
    })
}

/// 是否工作日（周一至周五）
pub fn is_workday(weekday: Weekday) -> bool {
    !matches!(weekday, Weekday::Sat | Weekday::Sun)
}

/// 当前时刻是否落在 [start, end) 且不在午休
fn in_active_window(now_minutes: u32, cfg: &WaterConfig) -> bool {
    if now_minutes < cfg.start || now_minutes >= cfg.end {
        return false;
    }
    !(now_minutes >= cfg.lunch_start && now_minutes < cfg.lunch_end)
}

/// 是否与作息提醒时间点冲突（±3 分钟内）
fn near_work_slot(now_minutes: u32, cfg: &WaterConfig) -> bool {
    cfg.work_slots
        .iter()
        .any(|slot| now_minutes.abs_diff(*slot) < WORK_SLOT_COLLISION_MINUTES)
}

/// 当日分钟数
fn minutes_of(now: DateTime<Local>) -> u32 {
    now.hour() * 60 + now.minute()
}

/// 解析 `now_iso()` 产生的本地时间字符串
fn parse_local_iso(raw: &str) -> Option<DateTime<Local>> {
    DateTime::parse_from_rfc3339(raw)
        .ok()
        .map(|dt| dt.with_timezone(&Local))
}

/// 喝水提醒触发判定（纯函数）
///
/// `last_fired` 为上次喝水提醒时间（ISO-8601）；为空或非今天时，
/// 表示今天还没提醒过，按「首次偏移」判断。
pub fn should_fire(now: DateTime<Local>, cfg: &WaterConfig, last_fired: Option<&str>) -> bool {
    if !is_workday(now.weekday()) {
        return false;
    }
    let now_minutes = minutes_of(now);
    if !in_active_window(now_minutes, cfg) {
        return false;
    }
    if near_work_slot(now_minutes, cfg) {
        return false;
    }

    match last_fired.and_then(parse_local_iso) {
        // 今天提醒过 → 间隔判断
        Some(dt) if dt.date_naive() == now.date_naive() => {
            now.signed_duration_since(dt).num_minutes() >= cfg.interval_minutes as i64
        }
        // 今天还没提醒过（含昨天 / 从未）→ 首次固定 start + 5 分钟
        _ => now_minutes >= cfg.start + FIRST_OFFSET_MINUTES,
    }
}

/// 站立提醒触发判定（纯函数）
///
/// 锚定「今日最新一条饮水记录」：
/// - 开关关闭 / 无记录 / 非工作日 / 不在作息时段 / 午休 → false
/// - 未到 `logged_at + stand_delay_minutes` → false
/// - 该记录已提醒过（`last_stand_for_log_id`）→ false
pub fn should_stand(
    now: DateTime<Local>,
    cfg: &WaterConfig,
    enabled: bool,
    latest_log: Option<&WaterLog>,
    last_stand_for_log_id: Option<&str>,
) -> bool {
    if !enabled || !is_workday(now.weekday()) {
        return false;
    }
    let Some(log) = latest_log else {
        return false;
    };
    if last_stand_for_log_id == Some(log.id.as_str()) {
        return false;
    }
    let Some(logged_at) = parse_local_iso(&log.logged_at) else {
        return false;
    };
    if logged_at.date_naive() != now.date_naive() {
        return false;
    }
    if !in_active_window(minutes_of(now), cfg) {
        return false;
    }
    now >= logged_at + Duration::minutes(cfg.stand_delay_minutes as i64)
}

/// 今日汇总（纯函数）：按本地日期过滤并求和
pub fn today_summary(logs: &[WaterLog], today: NaiveDate) -> WaterTodaySummary {
    let mut records: Vec<WaterLog> = logs
        .iter()
        .filter(|log| {
            parse_local_iso(&log.logged_at)
                .map(|dt| dt.date_naive() == today)
                .unwrap_or(false)
        })
        .cloned()
        .collect();
    records.sort_by(|a, b| b.logged_at.cmp(&a.logged_at));
    WaterTodaySummary {
        date: today.format("%Y-%m-%d").to_string(),
        total_ml: records.iter().map(|l| l.amount_ml as i64).sum(),
        cups: records.len() as i64,
        logs: records,
    }
}

/// 最近 `days` 天每日累计（纯函数），按日期倒序，缺失的日期补 0
pub fn group_daily_totals(logs: &[WaterLog], today: NaiveDate, days: u32) -> Vec<WaterDailyTotal> {
    let days = days.clamp(1, MAX_RECENT_DAYS);
    (0..days)
        .filter_map(|offset| today.checked_sub_signed(Duration::days(offset as i64)))
        .map(|date| {
            let total: i64 = logs
                .iter()
                .filter(|log| {
                    parse_local_iso(&log.logged_at)
                        .map(|dt| dt.date_naive() == date)
                        .unwrap_or(false)
                })
                .map(|log| log.amount_ml as i64)
                .sum();
            WaterDailyTotal {
                date: date.format("%Y-%m-%d").to_string(),
                total_ml: total,
            }
        })
        .collect()
}

/// 写入一条饮水记录
pub async fn add_log(db: &DatabaseConnection, amount_ml: i32) -> CmdResult<WaterLog> {
    let active = WaterLogActiveModel {
        id: Set(new_uuid()),
        amount_ml: Set(amount_ml),
        logged_at: Set(now_iso()),
        created_at: Set(now_iso()),
    };
    let row = active.insert(db).await?;
    Ok(WaterLog {
        id: row.id,
        amount_ml: row.amount_ml,
        logged_at: row.logged_at,
    })
}

/// 查询 `since`（本地时间）之后的记录，按时间倒序
async fn logs_since(db: &DatabaseConnection, since: DateTime<Local>) -> CmdResult<Vec<WaterLog>> {
    let since_str = since
        .with_timezone(&Local)
        .format("%Y-%m-%dT%H:%M:%S%.f%:z")
        .to_string();
    let rows = Entity::find()
        .filter(Column::LoggedAt.gte(since_str))
        .order_by_desc(Column::LoggedAt)
        .all(db)
        .await?;
    Ok(rows
        .into_iter()
        .map(|row| WaterLog {
            id: row.id,
            amount_ml: row.amount_ml,
            logged_at: row.logged_at,
        })
        .collect())
}

/// 今日 00:00（本地）
fn start_of_today(today: NaiveDate) -> DateTime<Local> {
    Local
        .from_local_datetime(&today.and_hms_opt(0, 0, 0).expect("00:00:00 合法"))
        .earliest()
        .unwrap_or_else(Local::now)
}

/// 今日饮水汇总（DB）
pub async fn summary_today(db: &DatabaseConnection) -> CmdResult<WaterTodaySummary> {
    let today = Local::now().date_naive();
    let logs = logs_since(db, start_of_today(today)).await?;
    Ok(today_summary(&logs, today))
}

/// 最近 `days` 天每日累计（DB）
pub async fn summary_recent(db: &DatabaseConnection, days: u32) -> CmdResult<Vec<WaterDailyTotal>> {
    let days = days.clamp(1, MAX_RECENT_DAYS);
    let today = Local::now().date_naive();
    let first_day = today
        .checked_sub_signed(Duration::days(days.saturating_sub(1) as i64))
        .unwrap_or(today);
    let logs = logs_since(db, start_of_today(first_day)).await?;
    Ok(group_daily_totals(&logs, today, days))
}

/// 今日最新一条饮水记录（站立提醒锚点）
pub async fn latest_today_log(db: &DatabaseConnection) -> CmdResult<Option<WaterLog>> {
    let today = Local::now().date_naive();
    let logs = logs_since(db, start_of_today(today)).await?;
    Ok(logs.into_iter().next())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::models::settings::Settings;

    const START: u32 = 9 * 60;
    const LUNCH_START: u32 = 13 * 60;
    const LUNCH_END: u32 = 14 * 60;
    const END: u32 = 18 * 60;

    fn cfg() -> WaterConfig {
        WaterConfig {
            start: START,
            end: END,
            lunch_start: LUNCH_START,
            lunch_end: LUNCH_END,
            interval_minutes: 30,
            cup_ml: 250,
            stand_delay_minutes: 20,
            work_slots: vec![9 * 60, 11 * 60 + 30, 14 * 60 + 5, 18 * 60],
        }
    }

    /// 2026-11-26 是周四
    fn at(y: i32, m: u32, d: u32, hh: u32, mm: u32) -> DateTime<Local> {
        Local
            .with_ymd_and_hms(y, m, d, hh, mm, 0)
            .single()
            .expect("本地时间构造失败")
    }

    fn log_at(dt: DateTime<Local>, id: &str) -> WaterLog {
        WaterLog {
            id: id.to_string(),
            amount_ml: 250,
            logged_at: dt.format("%Y-%m-%dT%H:%M:%S%.f%:z").to_string(),
        }
    }

    #[test]
    fn config_defaults_from_settings() {
        let cfg = build_config(&Settings::default()).expect("默认配置合法");
        assert_eq!(cfg.start, 9 * 60);
        assert_eq!(cfg.end, 18 * 60);
        assert_eq!(cfg.interval_minutes, 30);
        assert_eq!(cfg.cup_ml, 250);
        assert_eq!(cfg.stand_delay_minutes, 20);
        assert_eq!(cfg.work_slots.len(), 4);
    }

    #[test]
    fn invalid_order_disables_config() {
        let mut s = Settings::default();
        s.water_lunch_start = "19:00".to_string();
        assert!(build_config(&s).is_none());
        s.water_lunch_start = "13:00".to_string();
        s.water_start_time = "abc".to_string();
        assert!(build_config(&s).is_none());
    }

    #[test]
    fn weekend_never_fires() {
        assert!(!should_fire(at(2026, 11, 28, 10, 5), &cfg(), None));
        assert!(!should_fire(at(2026, 11, 29, 10, 5), &cfg(), None));
    }

    #[test]
    fn first_fire_is_start_plus_five_minutes() {
        // 09:04 不弹，09:05 弹（当天无记录）
        assert!(!should_fire(at(2026, 11, 26, 9, 4), &cfg(), None));
        assert!(should_fire(at(2026, 11, 26, 9, 5), &cfg(), None));
    }

    #[test]
    fn no_fire_before_start_or_after_end() {
        assert!(!should_fire(at(2026, 11, 26, 8, 59), &cfg(), None));
        assert!(!should_fire(at(2026, 11, 26, 18, 0), &cfg(), None));
        assert!(!should_fire(at(2026, 11, 26, 17, 59), &cfg(), None));
    }

    #[test]
    fn lunch_break_is_skipped() {
        assert!(!should_fire(at(2026, 11, 26, 13, 0), &cfg(), None));
        assert!(!should_fire(at(2026, 11, 26, 13, 59), &cfg(), None));
        assert!(should_fire(at(2026, 11, 26, 14, 8), &cfg(), None));
    }

    #[test]
    fn collision_with_work_reminder_is_postponed() {
        // 14:05 与作息「下午上班」冲突 → 跳过；14:08 之后才允许
        assert!(!should_fire(at(2026, 11, 26, 14, 5), &cfg(), None));
        assert!(!should_fire(at(2026, 11, 26, 14, 7), &cfg(), None));
        assert!(should_fire(at(2026, 11, 26, 14, 8), &cfg(), None));
    }

    #[test]
    fn interval_must_elapse() {
        let last = at(2026, 11, 26, 10, 5)
            .format("%Y-%m-%dT%H:%M:%S%.f%:z")
            .to_string();
        assert!(!should_fire(
            at(2026, 11, 26, 10, 20),
            &cfg(),
            Some(last.as_str())
        ));
        assert!(should_fire(
            at(2026, 11, 26, 10, 35),
            &cfg(),
            Some(last.as_str())
        ));
    }

    #[test]
    fn yesterday_last_fired_resets_baseline() {
        let last = at(2026, 11, 25, 17, 35)
            .format("%Y-%m-%dT%H:%M:%S%.f%:z")
            .to_string();
        assert!(!should_fire(
            at(2026, 11, 26, 9, 4),
            &cfg(),
            Some(last.as_str())
        ));
        assert!(should_fire(
            at(2026, 11, 26, 9, 5),
            &cfg(),
            Some(last.as_str())
        ));
    }

    #[test]
    fn stand_requires_delay_and_dedup() {
        let latest = log_at(at(2026, 11, 26, 10, 0), "w1");
        // 未到 20 分钟
        assert!(!should_stand(
            at(2026, 11, 26, 10, 19),
            &cfg(),
            true,
            Some(&latest),
            None
        ));
        // 已到 20 分钟
        assert!(should_stand(
            at(2026, 11, 26, 10, 20),
            &cfg(),
            true,
            Some(&latest),
            None
        ));
        // 同一条记录已提醒过
        assert!(!should_stand(
            at(2026, 11, 26, 10, 25),
            &cfg(),
            true,
            Some(&latest),
            Some("w1")
        ));
    }

    #[test]
    fn stand_skipped_outside_window_or_disabled() {
        let latest = log_at(at(2026, 11, 26, 12, 55), "w2");
        // 12:55 + 20 = 13:15，落在午休
        assert!(!should_stand(
            at(2026, 11, 26, 13, 20),
            &cfg(),
            true,
            Some(&latest),
            None
        ));
        // 开关关闭
        let l = log_at(at(2026, 11, 26, 10, 0), "w3");
        assert!(!should_stand(
            at(2026, 11, 26, 10, 30),
            &cfg(),
            false,
            Some(&l),
            None
        ));
        // 昨天记录不触发
        let old = log_at(at(2026, 11, 25, 10, 0), "w4");
        assert!(!should_stand(
            at(2026, 11, 26, 10, 30),
            &cfg(),
            true,
            Some(&old),
            None
        ));
    }

    #[test]
    fn today_summary_groups_by_local_date() {
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        let logs = vec![
            log_at(at(2026, 11, 26, 9, 10), "a"),
            log_at(at(2026, 11, 26, 10, 10), "b"),
            log_at(at(2026, 11, 25, 10, 10), "c"),
        ];
        let summary = today_summary(&logs, today);
        assert_eq!(summary.total_ml, 500);
        assert_eq!(summary.cups, 2);
        assert_eq!(summary.logs.len(), 2);
    }

    #[test]
    fn daily_totals_fill_missing_days() {
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        let logs = vec![
            log_at(at(2026, 11, 26, 9, 10), "a"),
            log_at(at(2026, 11, 24, 9, 10), "b"),
        ];
        let totals = group_daily_totals(&logs, today, 3);
        assert_eq!(totals.len(), 3);
        assert_eq!(totals[0].date, "2026-11-26");
        assert_eq!(totals[0].total_ml, 250);
        assert_eq!(totals[1].total_ml, 0);
        assert_eq!(totals[2].date, "2026-11-24");
        assert_eq!(totals[2].total_ml, 250);
    }
}
