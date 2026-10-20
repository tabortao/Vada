//! 通用工具（GPUI 版 / 2026-10-20）
//!
//! 1. 日期 / 周期计算：对齐 React `src/lib/review.ts` 与 `src/lib/calendarGrid.ts`
//!    （ISO 周编号、日/周/月/年周期键、月历网格）
//! 2. 项目类型 / 阶段字典：React 版存 localStorage，GPUI 版落盘
//!    `{data_dir}/taxonomy.json`，默认值与 `src/stores/taxonomy.ts` 一致

use std::path::{Path, PathBuf};

use chrono::{Datelike, Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};

/// 今日（本地时区）
pub fn today() -> NaiveDate {
    Local::now().date_naive()
}

/// ISO 字符串 / 日期字符串 → NaiveDate（只取前 10 字符）
pub fn parse_date(s: &str) -> Option<NaiveDate> {
    let head = s.get(0..10).unwrap_or(s);
    NaiveDate::parse_from_str(head, "%Y-%m-%d").ok()
}

/// `YYYY-MM-DD`
pub fn date_key(d: NaiveDate) -> String {
    d.format("%Y-%m-%d").to_string()
}

/// 本周一
pub fn start_of_week(d: NaiveDate) -> NaiveDate {
    d - Duration::days(d.weekday().num_days_from_monday() as i64)
}

/// ISO 周键 `YYYY-Www`（对齐 React isoWeekKey）
pub fn iso_week_key(d: NaiveDate) -> String {
    let iso = d.iso_week();
    format!("{}-W{:02}", iso.year(), iso.week())
}

/// ISO 周键 → 起止日期（周一 → 周日）
pub fn iso_week_range(key: &str) -> (NaiveDate, NaiveDate) {
    let mut parts = key.split("-W");
    let year: i32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(1970);
    let week: u32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(1);
    // 锚点：1 月 4 日所在周为第 1 周
    let jan4 = NaiveDate::from_ymd_opt(year, 1, 4).unwrap_or_else(|| today());
    let monday = start_of_week(jan4) + Duration::weeks(week.saturating_sub(1) as i64);
    (monday, monday + Duration::days(6))
}

/// 月键 → 起止日期
pub fn month_range(key: &str) -> (NaiveDate, NaiveDate) {
    let mut parts = key.split('-');
    let year: i32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(1970);
    let month: u32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(1);
    let start = NaiveDate::from_ymd_opt(year, month, 1).unwrap_or_else(|| today());
    let next = if month == 12 {
        NaiveDate::from_ymd_opt(year + 1, 1, 1)
    } else {
        NaiveDate::from_ymd_opt(year, month + 1, 1)
    }
    .unwrap_or(start);
    (start, next - Duration::days(1))
}

/// 年键 → 起止日期
pub fn year_range(key: &str) -> (NaiveDate, NaiveDate) {
    let year: i32 = key.parse().unwrap_or(1970);
    let start = NaiveDate::from_ymd_opt(year, 1, 1).unwrap_or_else(|| today());
    let end = NaiveDate::from_ymd_opt(year, 12, 31).unwrap_or(start);
    (start, end)
}

/// 根据复盘类型生成当前周期键（daily / weekly / monthly / yearly）
pub fn period_key(kind: &str, d: NaiveDate) -> String {
    match kind {
        "weekly" => iso_week_key(d),
        "monthly" => d.format("%Y-%m").to_string(),
        "yearly" => d.format("%Y").to_string(),
        _ => date_key(d),
    }
}

/// 复盘类型 + 周期键 → 起止日期
pub fn period_range(kind: &str, key: &str) -> (NaiveDate, NaiveDate) {
    match kind {
        "weekly" => iso_week_range(key),
        "monthly" => month_range(key),
        "yearly" => year_range(key),
        _ => {
            let d = parse_date(key).unwrap_or_else(today);
            (d, d)
        }
    }
}

/// 月历网格：返回 6 行 × 7 列（周一为行首）
pub fn month_grid(year: i32, month: u32) -> Vec<Vec<NaiveDate>> {
    let first = NaiveDate::from_ymd_opt(year, month, 1).unwrap_or_else(today);
    let grid_start = start_of_week(first);
    (0..6)
        .map(|row| {
            (0..7)
                .map(|col| grid_start + Duration::days(row * 7 + col))
                .collect()
        })
        .collect()
}

/// 任务锚定日：due_date 优先，无截止日期则用 created_at
pub fn task_anchor_day(due_date: Option<&str>, created_at: &str) -> Option<NaiveDate> {
    due_date
        .and_then(parse_date)
        .or_else(|| parse_date(created_at))
}

/// 是否逾期未完成（有截止日期且早于今天）
pub fn is_overdue(due_date: Option<&str>, status: &str) -> bool {
    if status == "done" || status == "cancelled" {
        return false;
    }
    due_date
        .and_then(parse_date)
        .map(|d| d < today())
        .unwrap_or(false)
}

/// 展示：`YYYY-MM-DD` → `MM/DD`（空值 → `-`）
pub fn short_date(iso: &Option<String>) -> String {
    iso.as_deref()
        .and_then(parse_date)
        .map(|d| d.format("%m/%d").to_string())
        .unwrap_or_else(|| "-".to_string())
}

/// 展示：截止时间（含 HH:mm）
pub fn due_label(iso: &Option<String>) -> String {
    match iso.as_deref() {
        Some(s) if s.len() >= 16 => format!("{} {}", &s[5..10].replace('-', "/"), &s[11..16]),
        Some(s) => short_date(&Some(s.to_string())),
        None => "无截止".to_string(),
    }
}

/// 金额展示（人民币）
pub fn currency(v: f64) -> String {
    format!("¥{:.2}", v)
}

/// 文本截断（字符数，不破坏 UTF-8）
pub fn clip(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    let mut out: String = s.chars().take(max).collect();
    out.push('…');
    out
}

/// 项目类型 / 阶段字典（默认值与 React `stores/taxonomy.ts` 对齐）
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Taxonomy {
    /// (value, label)
    pub project_types: Vec<(String, String)>,
    /// (value, label)
    pub project_phases: Vec<(String, String)>,
}

impl Default for Taxonomy {
    fn default() -> Self {
        Self {
            project_types: vec![
                ("green".into(), "绿建评价".into()),
                ("sponge".into(), "海绵城市".into()),
                ("energy".into(), "节能咨询".into()),
                ("other".into(), "其他".into()),
            ],
            project_phases: vec![
                ("pre_consult".into(), "前期咨询".into()),
                ("scheme".into(), "方案设计".into()),
                ("construction".into(), "施工图设计".into()),
                ("construction_support".into(), "施工配合".into()),
                ("closing".into(), "收尾交付".into()),
            ],
        }
    }
}

impl Taxonomy {
    fn path(data_dir: &Path) -> PathBuf {
        data_dir.join("taxonomy.json")
    }

    /// 从数据目录加载；缺失/损坏时回落到默认字典
    pub fn load(data_dir: &Path) -> Self {
        std::fs::read_to_string(Self::path(data_dir))
            .ok()
            .and_then(|s| serde_json::from_str::<Taxonomy>(&s).ok())
            .filter(|t| !t.project_types.is_empty() && !t.project_phases.is_empty())
            .unwrap_or_default()
    }

    /// 保存到数据目录（失败仅告警）
    #[allow(dead_code)]
    pub fn save(&self, data_dir: &Path) {
        match serde_json::to_string_pretty(self) {
            Ok(json) => {
                if let Err(e) = std::fs::write(Self::path(data_dir), json) {
                    tracing::warn!("taxonomy 保存失败: {e}");
                }
            }
            Err(e) => tracing::warn!("taxonomy 序列化失败: {e}"),
        }
    }

    /// value → label（找不到时原样返回）
    pub fn type_label(&self, value: &str) -> String {
        self.project_types
            .iter()
            .find(|(v, _)| v == value)
            .map(|(_, l)| l.clone())
            .unwrap_or_else(|| value.to_string())
    }

    /// value → label（找不到时原样返回）
    pub fn phase_label(&self, value: &str) -> String {
        self.project_phases
            .iter()
            .find(|(v, _)| v == value)
            .map(|(_, l)| l.clone())
            .unwrap_or_else(|| value.to_string())
    }
}
