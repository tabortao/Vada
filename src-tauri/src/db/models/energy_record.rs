//! `energy_records` 表 DTO
//!
//! 与 `entities/energy_record.rs` 字段保持一致；用于 IPC 边界。

use serde::{Deserialize, Serialize};

/// 能量记录 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnergyRecord {
    pub id: String,
    /// 能量值 1-10
    pub energy: i32,
    /// 心情标签（可选）
    pub mood: Option<String>,
    /// 备注
    pub note: Option<String>,
    /// 用户记录时间
    pub recorded_at: String,
    /// 数据库写入时间
    pub created_at: String,
}

/// 创建能量记录输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnergyRecordInput {
    /// 能量值 1-10
    pub energy: i32,
    /// 心情标签（可选）
    #[serde(default)]
    pub mood: Option<String>,
    /// 备注（可选）
    #[serde(default)]
    pub note: Option<String>,
    /// 用户记录时间（可选，默认服务端 now）
    #[serde(default)]
    pub recorded_at: Option<String>,
}

/// 能量记录过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct EnergyFilter {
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

/// 能量统计
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct EnergyStats {
    /// 今日平均能量（保留 1 位小数）
    pub today_avg: f64,
    /// 今日记录数
    pub today_count: i64,
    /// 本周平均能量
    pub week_avg: f64,
    /// 本周记录数
    pub week_count: i64,
    /// 最近一条记录
    pub latest: Option<EnergyRecord>,
}
