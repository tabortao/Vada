//! `reviews` 表 DTO
//!
//! 复盘记录：日 / 周 / 月 / 年复盘，按 `period_key` 唯一索引。
//! - 日：`period_key = YYYY-MM-DD`
//! - 周：`period_key = YYYY-Www`（ISO 周）
//! - 月：`period_key = YYYY-MM`
//! - 年：`period_key = YYYY`
//!
//! 与 `entities/review.rs` 字段保持一致；用于 IPC 边界。

use serde::{Deserialize, Serialize};

/// 复盘类型（M1 预留字段）
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ReviewType {
    /// 日复盘
    Daily,
    /// 周复盘
    Weekly,
    /// 月复盘
    Monthly,
    /// 年复盘
    Yearly,
}

#[allow(dead_code)]
impl ReviewType {
    pub fn as_str(&self) -> &'static str {
        match self {
            ReviewType::Daily => "daily",
            ReviewType::Weekly => "weekly",
            ReviewType::Monthly => "monthly",
            ReviewType::Yearly => "yearly",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "daily" => ReviewType::Daily,
            "weekly" => ReviewType::Weekly,
            "monthly" => ReviewType::Monthly,
            "yearly" => ReviewType::Yearly,
            _ => ReviewType::Daily,
        }
    }
}

/// 复盘记录 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Review {
    pub id: String,
    /// 复盘类型：daily / weekly / monthly / yearly
    pub review_type: String,
    /// 周期键（如 `2026-07-08` / `2026-W28` / `2026-07` / `2026`）
    pub period_key: String,
    /// 周期起始日期（ISO-8601 短日期，YYYY-MM-DD）
    pub period_start: String,
    /// 周期结束日期（ISO-8601 短日期，YYYY-MM-DD）
    pub period_end: String,
    /// 完成的任务数（周期内）
    #[serde(default)]
    pub completed_tasks: Option<i32>,
    /// 专注总时长（分钟）
    #[serde(default)]
    pub total_minutes: Option<i32>,
    /// 平均能量（1-10，可空）
    #[serde(default)]
    pub energy_avg: Option<f64>,
    /// 心情标签（如「充实 / 疲惫 / 平稳」等，可空）
    #[serde(default)]
    pub mood: Option<String>,
    /// 用户手写复盘笔记
    #[serde(default)]
    pub notes: Option<String>,
    /// AI 总结（可选，AI 润色后写入）
    #[serde(default)]
    pub ai_summary: Option<String>,
    pub created_at: String,
    /// 最后更新时间
    #[serde(default)]
    pub updated_at: Option<String>,
}

/// 创建 / 更新复盘输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewInput {
    /// 复盘类型
    pub review_type: String,
    /// 周期键
    pub period_key: String,
    /// 周期起始
    pub period_start: String,
    /// 周期结束
    pub period_end: String,
    /// 完成任务数（可选，service 会自动从 task 聚合）
    #[serde(default)]
    pub completed_tasks: Option<i32>,
    /// 专注总时长（分钟，可选，service 会自动从 focus_sessions 聚合）
    #[serde(default)]
    pub total_minutes: Option<i32>,
    /// 平均能量（可选，service 会自动从 energy_records 聚合）
    #[serde(default)]
    pub energy_avg: Option<f64>,
    /// 心情标签
    #[serde(default)]
    pub mood: Option<String>,
    /// 复盘笔记
    #[serde(default)]
    pub notes: Option<String>,
    /// AI 总结
    #[serde(default)]
    pub ai_summary: Option<String>,
}

/// 复盘查询过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReviewFilter {
    #[serde(default)]
    pub review_type: Option<String>,
    /// 起始 period_key 包含过滤（>=）
    #[serde(default)]
    pub since: Option<String>,
    /// 结束 period_key 包含过滤（<=）
    #[serde(default)]
    pub until: Option<String>,
    /// 限制条数
    #[serde(default)]
    pub limit: Option<i32>,
}

/// 复盘自动统计（不含用户输入）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReviewStats {
    /// 周期内完成的任务数
    pub completed_tasks: i32,
    /// 周期内专注总时长（分钟）
    pub total_minutes: i32,
    /// 周期内平均能量
    pub energy_avg: f64,
}
