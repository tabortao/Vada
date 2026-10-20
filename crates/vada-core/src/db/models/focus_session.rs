//! `focus_sessions` 表 DTO
//!
//! 与 `entities/focus_session.rs` 字段保持一致；`i32` 转 `bool` 仅在 DTO 边界。

use serde::{Deserialize, Serialize};

/// 专注模式（M1 预留字段）
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum FocusMode {
    /// 番茄钟（默认 25 分钟）
    Pomodoro,
    /// 自由计时
    Free,
}

#[allow(dead_code)]
impl FocusMode {
    pub fn as_str(&self) -> &'static str {
        match self {
            FocusMode::Pomodoro => "pomodoro",
            FocusMode::Free => "free",
        }
    }
}

/// 专注记录 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FocusSession {
    pub id: String,
    pub task_id: String,
    /// 项目 ID（v2.0.0：可空，收件箱任务专注时为 None）
    pub project_id: Option<String>,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub duration_min: i32,
    pub mode: Option<String>,
    pub interrupted: bool,
    pub interrupt_reason: Option<String>,
    pub note: Option<String>,
    /// 当前段暂停时间戳（NULL = 未暂停）
    #[serde(default)]
    pub paused_at: Option<String>,
    /// 累计已经历的暂停时长（秒）
    #[serde(default)]
    pub paused_total_seconds: i32,
}

/// 开始专注输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FocusStartInput {
    pub task_id: String,
    /// 专注模式：pomodoro / free（默认 free）
    #[serde(default)]
    pub mode: Option<String>,
}

/// 结束专注输入
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FocusStopInput {
    pub id: String,
    /// 是否被打断
    #[serde(default)]
    pub interrupted: bool,
    #[serde(default)]
    pub interrupt_reason: Option<String>,
    #[serde(default)]
    pub note: Option<String>,
    /// 实际专注秒数（v2.0.0：番茄钟模式下由前端传"倒计时总长 - 剩余秒"，
    /// 后端据此计算 duration_min；若为 None 则回退到墙钟计算）
    #[serde(default)]
    pub duration_seconds: Option<i32>,
}

/// 专注记录过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FocusFilter {
    #[serde(default)]
    pub task_id: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    /// 仅返回 ended_at IS NULL 的（运行中）
    #[serde(default)]
    pub active: Option<bool>,
    /// 起始日期（YYYY-MM-DD），包含
    #[serde(default)]
    pub since: Option<String>,
    /// 截止日期（YYYY-MM-DD），包含
    #[serde(default)]
    pub until: Option<String>,
    /// 限制返回数量
    #[serde(default)]
    pub limit: Option<i32>,
}

/// 专注统计
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FocusStats {
    /// 今日累计专注分钟
    pub today_total_min: i64,
    /// 今日专注次数
    pub today_session_count: i64,
    /// 本周累计专注分钟
    pub week_total_min: i64,
    /// 本周专注次数
    pub week_session_count: i64,
    /// 当前运行中的 session
    pub current_session: Option<FocusSession>,
}
