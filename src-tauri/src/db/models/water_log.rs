//! 喝水提醒 DTO（v2.32.0 / T-3126）
//!
//! 仅在 IPC / 服务层之间传递，不直接对应数据库行（数据库行见
//! [`crate::db::entities::water_log`]）。

use serde::{Deserialize, Serialize};

/// 单条饮水记录
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WaterLog {
    pub id: String,
    pub amount_ml: i32,
    /// UTC ISO-8601
    pub logged_at: String,
}

/// 今日饮水汇总
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WaterTodaySummary {
    /// 本地日期 `YYYY-MM-DD`
    pub date: String,
    pub total_ml: i64,
    /// 杯数（记录条数）
    pub cups: i64,
    /// 当日记录（按时间倒序）
    pub logs: Vec<WaterLog>,
}

/// 单日累计（最近 7 天列表用）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WaterDailyTotal {
    /// 本地日期 `YYYY-MM-DD`
    pub date: String,
    pub total_ml: i64,
}

/// 水提醒弹窗数据（后端 → 前端）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WaterReminderPayload {
    /// "drink"（喝水）/ "stand"（站立）
    pub kind: String,
    /// 触发时间（ISO-8601）
    pub fired_at: String,
    /// drink：建议饮水量；stand：最近一杯的实际水量
    pub amount_ml: i32,
    pub today_total_ml: i64,
    pub today_cups: i64,
    /// 站立提醒的延迟分钟数（仅 stand 使用，便于前端文案）
    #[serde(default)]
    pub stand_delay_minutes: u32,
    /// 卡片自动关闭秒数（v2.32.1：喝水 / 站立分别可配置，默认 10）
    #[serde(default)]
    pub auto_close_seconds: u32,
}
