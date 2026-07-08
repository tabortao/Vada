//! `reports` 表 DTO（M3-C 报告生成）
//!
//! 报告：周报 / 月报 / 年报 / 风险扫描等归档内容。
//! - 一份报告对应一段周期（period_start ~ period_end）
//! - 可选关联 project_id（项目专属报告 / None 表示全局报告）
//! - content_md：Markdown 报告正文（含已渲染的占位符）
//! - ai_polished：是否经过 AI 润色（0/1）
//! - status：draft（草稿）/ final（已定稿）/ archived（已归档）
//!
//! 与 `entities/report.rs` 字段保持一致；用于 IPC 边界。

use serde::{Deserialize, Serialize};

/// 报告类型（M3-C 预留）
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ReportType {
    /// 周报
    Weekly,
    /// 月报
    Monthly,
    /// 年报
    Yearly,
    /// 风险扫描报告
    Risk,
    /// 临时（手工新建）
    Adhoc,
}

#[allow(dead_code)]
impl ReportType {
    pub fn as_str(&self) -> &'static str {
        match self {
            ReportType::Weekly => "weekly",
            ReportType::Monthly => "monthly",
            ReportType::Yearly => "yearly",
            ReportType::Risk => "risk",
            ReportType::Adhoc => "adhoc",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "weekly" => ReportType::Weekly,
            "monthly" => ReportType::Monthly,
            "yearly" => ReportType::Yearly,
            "risk" => ReportType::Risk,
            _ => ReportType::Adhoc,
        }
    }
}

/// 报告状态
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ReportStatus {
    /// 草稿（可继续编辑）
    Draft,
    /// 已定稿
    Final,
    /// 已归档
    Archived,
}

impl ReportStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            ReportStatus::Draft => "draft",
            ReportStatus::Final => "final",
            ReportStatus::Archived => "archived",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "final" => ReportStatus::Final,
            "archived" => ReportStatus::Archived,
            _ => ReportStatus::Draft,
        }
    }
}

/// 报告 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Report {
    pub id: String,
    /// 关联项目 ID（None 表示全局报告）
    pub project_id: Option<String>,
    /// 报告类型（weekly / monthly / yearly / risk / adhoc）
    pub report_type: String,
    /// 周期起始日期（YYYY-MM-DD）
    pub period_start: String,
    /// 周期结束日期（YYYY-MM-DD）
    pub period_end: String,
    /// 导出文件绝对路径（None 表示未导出）
    pub file_path: Option<String>,
    /// Markdown 正文（含已渲染的占位符）
    pub content_md: Option<String>,
    /// 是否经过 AI 润色（0/1）
    pub ai_polished: i32,
    /// 生成时间（ISO-8601）
    pub generated_at: String,
    /// 报告状态（draft / final / archived）
    pub status: Option<String>,
}

/// 创建报告输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportInput {
    /// 关联项目 ID（None 表示全局报告）
    #[serde(default)]
    pub project_id: Option<String>,
    /// 报告类型
    pub report_type: String,
    /// 周期起始
    pub period_start: String,
    /// 周期结束
    pub period_end: String,
    /// 导出文件绝对路径
    #[serde(default)]
    pub file_path: Option<String>,
    /// Markdown 正文（可包含未渲染的 {{占位符}}）
    #[serde(default)]
    pub content_md: Option<String>,
    /// 报告状态（可选，默认 draft）
    #[serde(default)]
    pub status: Option<String>,
}

/// 更新报告输入（允许修改 file_path / content_md / status）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReportUpdateInput {
    #[serde(default)]
    pub file_path: Option<String>,
    #[serde(default)]
    pub content_md: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
}

/// 报告查询过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReportFilter {
    /// 按 report_type 过滤
    #[serde(default)]
    pub report_type: Option<String>,
    /// 按 project_id 过滤（None 表示全局报告）
    #[serde(default)]
    pub project_id: Option<String>,
    /// 起始 period_start 包含过滤（>=）
    #[serde(default)]
    pub since: Option<String>,
    /// 结束 period_end 包含过滤（<=）
    #[serde(default)]
    pub until: Option<String>,
    /// 状态过滤
    #[serde(default)]
    pub status: Option<String>,
    /// 限制条数
    #[serde(default)]
    pub limit: Option<i32>,
}

/// 渲染报告输入（将模板 + 占位符值渲染为最终内容并入库）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportRenderInput {
    /// 关联项目 ID（None 表示全局）
    #[serde(default)]
    pub project_id: Option<String>,
    /// 报告类型
    pub report_type: String,
    /// 周期起始
    pub period_start: String,
    /// 周期结束
    pub period_end: String,
    /// 模板正文（包含 {{key}} 占位符）
    pub template: String,
    /// 占位符值（key -> 值）
    #[serde(default)]
    pub values: std::collections::HashMap<String, serde_json::Value>,
    /// 状态（默认 draft）
    #[serde(default)]
    pub status: Option<String>,
}

/// 报告统计（按类型聚合）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReportStats {
    pub total: i32,
    pub by_type: std::collections::HashMap<String, i32>,
}
