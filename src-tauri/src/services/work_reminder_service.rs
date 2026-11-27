//! 上下班作息提醒服务（v2.31.0 / T-3125）
//!
//! 职责（不涉及窗口，窗口在 `commands/work_reminder.rs`）：
//! - 判断「此刻是否应该弹作息提醒」（纯函数，便于单测）
//! - 构造 / 判定每日去重标记
//! - 汇总工作台统计（供前端文案使用）
//!
//! ## 触发规则（D-167）
//! - 仅在**周一至周五**触发
//! - 四个时段：上班 `work_start_time`、午休 `work_lunch_time`、
//!   下午上班 `work_afternoon_time`、下班 `work_end_time`
//! - 触发宽限 30 分钟：只有在 `[目标时间, 目标时间 + 30min)` 内才触发
//!   （避免深夜开电脑突然弹「早安」，也让晚 20 分钟启动应用的用户仍能收到提醒）
//! - 同一时段同一天只触发一次（`work_reminder_last_fired` 持久化标记）
//! - 四个时间需严格递增；顺序非法视为配置异常 → 整体不触发，仅记录日志

use std::sync::Arc;

use chrono::{DateTime, Datelike, Local, NaiveDate, Timelike, Weekday};
use sea_orm::DatabaseConnection;
use serde::{Deserialize, Serialize};

use crate::services::dashboard_service::DashboardService;

/// 触发宽限（分钟）：目标时间后 30 分钟内才允许触发
pub const FIRE_GRACE_MINUTES: u32 = 30;

/// 作息提醒类型
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WorkReminderKind {
    /// 上班提醒（早安 + 鼓励）
    Morning,
    /// 午休提醒（上午结束，去吃午饭）
    Lunch,
    /// 下午上班提醒（回到工位，继续推进）
    Afternoon,
    /// 下班提醒（收工 + 休息）
    Evening,
}

impl WorkReminderKind {
    /// 序列化为前端使用的字符串（"morning" / "lunch" / "afternoon" / "evening"）
    pub fn as_str(&self) -> &'static str {
        match self {
            WorkReminderKind::Morning => "morning",
            WorkReminderKind::Lunch => "lunch",
            WorkReminderKind::Afternoon => "afternoon",
            WorkReminderKind::Evening => "evening",
        }
    }
}

/// 弹窗所需的最小统计（避免整个 DashboardStats 过重）
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WorkReminderStats {
    /// 今日待办
    pub today_todo: i64,
    /// 今日已完成
    pub today_done: i64,
    /// 进行中项目数
    pub active_projects: i64,
    /// 逾期任务数
    pub overdue_tasks: i64,
}

/// 弹窗数据（后端 → 前端）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkReminderPayload {
    /// "morning" | "lunch" | "afternoon" | "evening"
    pub kind: String,
    /// 触发时间（ISO-8601，前端用于显示卡片右上角时间）
    pub fired_at: String,
    /// 今日统计
    pub stats: WorkReminderStats,
    /// 卡片自动关闭秒数（v2.32.1：可在设置中配置，默认 5）
    pub auto_close_seconds: u32,
}

/// 解析 `"HH:mm"` 为 `(时, 分)`
///
/// 兼容 `"9:05"`（`<input type="time">` 正常输出为 `"09:05"`，这里仍做容错）。
/// 非法格式 / 越界（时 > 23 或分 > 59）返回 `None`。
pub fn parse_hhmm(s: &str) -> Option<(u32, u32)> {
    let mut parts = s.trim().split(':');
    let hour: u32 = parts.next()?.trim().parse().ok()?;
    let minute: u32 = parts.next()?.trim().parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    if hour > 23 || minute > 59 {
        return None;
    }
    Some((hour, minute))
}

/// 判断 `now` 是否工作日（周一至周五）
pub fn is_workday(weekday: Weekday) -> bool {
    !matches!(weekday, Weekday::Sat | Weekday::Sun)
}

/// 某日的触发标记值，如 `"2026-11-26#morning"`
pub fn fired_mark(date: NaiveDate, kind: WorkReminderKind) -> String {
    format!("{}#{}", date.format("%Y-%m-%d"), kind.as_str())
}

/// 是否已在 `date` 的 `kind` 时段触发过
pub fn already_fired(last: Option<&str>, date: NaiveDate, kind: WorkReminderKind) -> bool {
    last == Some(fired_mark(date, kind).as_str())
}

/// 当前时刻是否落在目标时间后的宽限窗口内
fn within_grace(now_minutes: u32, target_minutes: u32) -> bool {
    now_minutes >= target_minutes && now_minutes < target_minutes + FIRE_GRACE_MINUTES
}

/// 解析四个时段并按顺序校验（非法时间跳过该时段；已解析项必须严格递增）
///
/// 返回 `None` 表示顺序非法 → 整体不触发。
fn parse_slots(
    start: &str,
    lunch: &str,
    afternoon: &str,
    end: &str,
) -> Option<Vec<(WorkReminderKind, u32)>> {
    let raw_slots = [
        (WorkReminderKind::Morning, start),
        (WorkReminderKind::Lunch, lunch),
        (WorkReminderKind::Afternoon, afternoon),
        (WorkReminderKind::Evening, end),
    ];

    let mut parsed: Vec<(WorkReminderKind, u32)> = Vec::with_capacity(4);
    for (kind, raw) in raw_slots {
        match parse_hhmm(raw) {
            Some((h, m)) => parsed.push((kind, h * 60 + m)),
            None => tracing::warn!(
                kind = kind.as_str(),
                value = raw,
                "作息提醒：时间格式非法，跳过该时段"
            ),
        }
    }

    // 已解析时段必须严格递增（上班 < 午休 < 下午上班 < 下班）
    for pair in parsed.windows(2) {
        if pair[1].1 <= pair[0].1 {
            tracing::warn!(
                prev = pair[0].0.as_str(),
                next = pair[1].0.as_str(),
                "作息提醒：时间未按上班 → 午休 → 下午上班 → 下班递增，配置无效"
            );
            return None;
        }
    }

    Some(parsed)
}

/// 触发判定（纯函数）
///
/// 返回值：
/// - `Some(kind)`：本次应弹出对应卡片
/// - `None`：不触发（非工作日 / 不在宽限窗口 / 已触发过 / 时间配置非法）
pub fn should_fire(
    now: DateTime<Local>,
    start: &str,
    lunch: &str,
    afternoon: &str,
    end: &str,
    last_fired: Option<&str>,
) -> Option<WorkReminderKind> {
    if !is_workday(now.weekday()) {
        return None;
    }
    let now_minutes = now.hour() * 60 + now.minute();
    let date = now.date_naive();
    let slots = parse_slots(start, lunch, afternoon, end)?;

    for (kind, target) in slots {
        if within_grace(now_minutes, target) && !already_fired(last_fired, date, kind) {
            return Some(kind);
        }
    }
    None
}

/// 汇总今日统计（工作台同一数据源，保证与首页一致）
pub async fn collect_stats(db: Arc<DatabaseConnection>) -> WorkReminderStats {
    match DashboardService::new(db).stats().await {
        Ok(s) => WorkReminderStats {
            today_todo: s.today_todo,
            today_done: s.today_done,
            active_projects: s.active_projects,
            overdue_tasks: s.overdue_tasks,
        },
        Err(e) => {
            // 统计失败不应阻断提醒：退回全 0，前端文案会走「无待办」分支
            tracing::warn!("作息提醒：汇总今日统计失败，使用空统计: {e}");
            WorkReminderStats::default()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    const START: &str = "09:00";
    const LUNCH: &str = "11:30";
    const AFTERNOON: &str = "14:05";
    const END: &str = "18:00";

    /// 构造指定日期 + 时刻的本地时间（2026-11-26 是周四）
    fn at(y: i32, m: u32, d: u32, hh: u32, mm: u32) -> DateTime<Local> {
        Local
            .with_ymd_and_hms(y, m, d, hh, mm, 0)
            .single()
            .expect("本地时间构造失败")
    }

    #[test]
    fn parse_hhmm_accepts_padded_and_unpadded() {
        assert_eq!(parse_hhmm("09:00"), Some((9, 0)));
        assert_eq!(parse_hhmm("9:05"), Some((9, 5)));
        assert_eq!(parse_hhmm(" 18:30 "), Some((18, 30)));
        assert_eq!(parse_hhmm("23:59"), Some((23, 59)));
    }

    #[test]
    fn parse_hhmm_rejects_invalid() {
        assert_eq!(parse_hhmm("24:00"), None);
        assert_eq!(parse_hhmm("09:60"), None);
        assert_eq!(parse_hhmm("09"), None);
        assert_eq!(parse_hhmm("09:00:00"), None);
        assert_eq!(parse_hhmm(""), None);
        assert_eq!(parse_hhmm("ab:cd"), None);
    }

    #[test]
    fn morning_fires_on_workday_within_grace() {
        // 周四 09:00 整
        assert_eq!(
            should_fire(at(2026, 11, 26, 9, 0), START, LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Morning)
        );
        // 09:29 仍在宽限窗口内
        assert_eq!(
            should_fire(at(2026, 11, 26, 9, 29), START, LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Morning)
        );
    }

    #[test]
    fn morning_does_not_fire_before_target_or_after_grace() {
        // 08:59 早于目标时间
        assert_eq!(
            should_fire(at(2026, 11, 26, 8, 59), START, LUNCH, AFTERNOON, END, None),
            None
        );
        // 09:30 超出 30 分钟宽限
        assert_eq!(
            should_fire(at(2026, 11, 26, 9, 30), START, LUNCH, AFTERNOON, END, None),
            None
        );
    }

    #[test]
    fn lunch_fires_within_grace() {
        assert_eq!(
            should_fire(at(2026, 11, 26, 11, 30), START, LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Lunch)
        );
        assert_eq!(
            should_fire(at(2026, 11, 26, 11, 59), START, LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Lunch)
        );
        assert_eq!(
            should_fire(at(2026, 11, 26, 12, 0), START, LUNCH, AFTERNOON, END, None),
            None
        );
    }

    #[test]
    fn afternoon_fires_within_grace() {
        assert_eq!(
            should_fire(at(2026, 11, 26, 14, 5), START, LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Afternoon)
        );
        assert_eq!(
            should_fire(at(2026, 11, 26, 14, 34), START, LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Afternoon)
        );
        assert_eq!(
            should_fire(at(2026, 11, 26, 14, 35), START, LUNCH, AFTERNOON, END, None),
            None
        );
    }

    #[test]
    fn evening_fires_within_grace() {
        assert_eq!(
            should_fire(at(2026, 11, 26, 18, 0), START, LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Evening)
        );
        assert_eq!(
            should_fire(at(2026, 11, 26, 18, 25), START, LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Evening)
        );
    }

    #[test]
    fn weekend_never_fires() {
        // 2026-11-28 周六、2026-11-29 周日
        assert_eq!(
            should_fire(at(2026, 11, 28, 9, 0), START, LUNCH, AFTERNOON, END, None),
            None
        );
        assert_eq!(
            should_fire(at(2026, 11, 29, 18, 0), START, LUNCH, AFTERNOON, END, None),
            None
        );
    }

    #[test]
    fn already_fired_same_slot_is_skipped() {
        let date = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        let mark = fired_mark(date, WorkReminderKind::Lunch);
        assert_eq!(
            should_fire(
                at(2026, 11, 26, 11, 35),
                START,
                LUNCH,
                AFTERNOON,
                END,
                Some(&mark)
            ),
            None
        );
        // 午休标记不影响下午上班判定
        assert_eq!(
            should_fire(
                at(2026, 11, 26, 14, 6),
                START,
                LUNCH,
                AFTERNOON,
                END,
                Some(&mark)
            ),
            Some(WorkReminderKind::Afternoon)
        );
    }

    #[test]
    fn invalid_times_skip_only_that_slot() {
        // 上班时间非法 → 早安跳过，但午休仍可触发
        assert_eq!(
            should_fire(at(2026, 11, 26, 11, 30), "bad", LUNCH, AFTERNOON, END, None),
            Some(WorkReminderKind::Lunch)
        );
        // 四个都非法 → 永不触发
        assert_eq!(
            should_fire(at(2026, 11, 26, 18, 0), "bad", "bad", "bad", "bad", None),
            None
        );
    }

    #[test]
    fn out_of_order_times_disable_all() {
        // 午休晚于下午上班 → 顺序非法
        assert_eq!(
            should_fire(at(2026, 11, 26, 11, 30), START, "15:00", "14:00", END, None),
            None
        );
        // 下班早于下午上班
        assert_eq!(
            should_fire(at(2026, 11, 26, 18, 0), START, LUNCH, "17:00", "16:00", None),
            None
        );
        // 上班 == 午休
        assert_eq!(
            should_fire(at(2026, 11, 26, 11, 30), LUNCH, LUNCH, AFTERNOON, END, None),
            None
        );
    }

    #[test]
    fn fired_mark_round_trip() {
        let date = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        let mark = fired_mark(date, WorkReminderKind::Morning);
        assert_eq!(mark, "2026-11-26#morning");
        assert!(already_fired(Some(&mark), date, WorkReminderKind::Morning));
        assert!(!already_fired(Some(&mark), date, WorkReminderKind::Lunch));
        assert!(!already_fired(None, date, WorkReminderKind::Morning));
    }

    #[test]
    fn is_workday_matches_monday_to_friday() {
        assert!(is_workday(Weekday::Mon));
        assert!(is_workday(Weekday::Tue));
        assert!(is_workday(Weekday::Wed));
        assert!(is_workday(Weekday::Thu));
        assert!(is_workday(Weekday::Fri));
        assert!(!is_workday(Weekday::Sat));
        assert!(!is_workday(Weekday::Sun));
    }
}
