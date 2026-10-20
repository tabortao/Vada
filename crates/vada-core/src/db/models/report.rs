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
///
/// v2.5.0（T-1028）：
/// - 移除 `content_md`（迁出到磁盘 .md 文件）
/// - `file_path` 改 `String`（强制非空）
/// - 新增 `file_size` / `title` / `updated_at`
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
    /// v2.5.0：磁盘 .md 文件绝对路径（强制非空）
    pub file_path: String,
    /// v2.5.0：文件字节数缓存
    #[serde(default)]
    pub file_size: Option<i32>,
    /// v2.5.0：可读标题
    #[serde(default)]
    pub title: Option<String>,
    /// 是否经过 AI 润色（0/1）
    pub ai_polished: i32,
    /// 生成时间（ISO-8601）
    pub generated_at: String,
    /// v2.5.0：最近一次内容修改时间（ISO-8601）
    #[serde(default)]
    pub updated_at: Option<String>,
    /// 报告状态（draft / final / archived）
    pub status: Option<String>,
}

/// v2.5.0：报告内容 DTO（读 .md 文件返回）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportContent {
    /// 报告 ID
    pub report_id: String,
    /// 完整 Markdown 正文
    pub content_md: String,
    /// 实际字节数
    pub file_size: i32,
}

/// v2.5.0：报告版本快照 DTO
///
/// v2.5.8 / 任务 37：历史版本功能已取消，此结构体保留仅供老数据反序列化兼容，
/// 不再产生新数据。数据库 `report_versions` 表保留但不再写入。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct ReportVersion {
    pub id: String,
    pub report_id: String,
    /// 快照内容（仍存 DB，不存磁盘）
    pub content_md: String,
    /// initial / edit / ai_polish / restore
    pub reason: String,
    pub created_at: String,
    /// user / ai / system
    pub created_by: Option<String>,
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
    /// v2.5.0：磁盘 .md 文件绝对路径（create 时由 service 自动生成；外部可传 None）
    #[serde(default)]
    pub file_path: Option<String>,
    /// v2.5.0：报告内容（必须传入；service 会写到磁盘并清除此字段）
    #[serde(default)]
    pub content_md: Option<String>,
    /// 报告状态（可选，默认 draft）
    #[serde(default)]
    pub status: Option<String>,
}

/// 更新报告输入（v2.5.0：只允许修改 status / title；content 修改走 `report_update_content`）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReportUpdateInput {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    /// v2.5.0：报告内容更新（向后兼容旧调用，service 会忽略，提示改用 `report_update_content`）
    #[serde(default)]
    pub content_md: Option<String>,
    /// v2.5.0：file_path 更新（一般 service 自动管理）
    #[serde(default)]
    pub file_path: Option<String>,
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

/// v2.5.6 (T-1039)：AI 真生成输入
///
/// 流程：
/// 1. 调 `aggregate` 拉数据（按 project_id + 周期）
/// 2. 拼装 system / user prompt（user_prompt + JSON 序列化数据）
/// 3. 调 OpenAI 兼容 LLM 生成 Markdown
/// 4. 写入磁盘 .md 文件 + 入库（与 `render` 同样的 upsert 逻辑）
///
/// 与 `ReportRenderInput` 区别：
/// - 无 template：AI 是基于数据 + 提示词自由发挥，不依赖占位符模板
/// - 多一个 `user_prompt`：用户在「模板管理」Tab 自定义的 AI 提示词
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportAiInput {
    /// 关联项目 ID（None 表示全局）
    #[serde(default)]
    pub project_id: Option<String>,
    /// 报告类型
    pub report_type: String,
    /// 周期起始
    pub period_start: String,
    /// 周期结束
    pub period_end: String,
    /// 用户自定义 AI 提示词（来自「模板管理 → AI 提示词」）
    pub user_prompt: String,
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

// =============================================================================
// T-1027 自动汇总 DTO（v2.4.0）
// =============================================================================

/// 自动汇总输入
///
/// - `project_id`：None 表示全局报告；Some(id) 表示项目专属报告
/// - `report_type`：weekly / monthly / yearly / adhoc
/// - `period_start` / `period_end`：周期起止（YYYY-MM-DD 字符串）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportAggregateInput {
    /// 关联项目 ID（None 表示全局）
    #[serde(default)]
    pub project_id: Option<String>,
    /// 报告类型
    pub report_type: String,
    /// 周期起始日期（YYYY-MM-DD）
    pub period_start: String,
    /// 周期结束日期（YYYY-MM-DD）
    pub period_end: String,
}

/// 任务摘要（聚合结果用）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TaskSummary {
    pub id: String,
    pub title: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub status: String,
    pub priority: String,
    pub due_date: Option<String>,
    pub completed_at: Option<String>,
}

/// 项目摘要（聚合结果用）
///
/// **v2.5.4 (T-1037) 扩展**：每个项目新增 4 个周期内统计字段：
/// - `task_completed`：周期内完成任务数
/// - `task_total`：周期内任务总数（已完成 + 进行中）
/// - `focus_minutes`：周期内专注分钟数
/// - `focus_share`：专注占比 0.0-100.0（相对所有项目的总专注）
///
/// 新增字段均 `#[serde(default)]` 向后兼容（v2.5.2 / v2.5.3 老 payload 仍能反序列化）。
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub phase: Option<String>,
    /// 项目完成率（0.0-100.0，全局历史完成率）
    pub progress: f64,
    /// v2.5.4：周期内完成的任务数
    #[serde(default)]
    pub task_completed: i32,
    /// v2.5.4：周期内任务总数（已完成 + 进行中）
    #[serde(default)]
    pub task_total: i32,
    /// v2.5.4：周期内专注分钟数
    #[serde(default)]
    pub focus_minutes: i32,
    /// v2.5.4：专注占比 0.0-100.0（相对所有项目的总专注分钟）
    #[serde(default)]
    pub focus_share: f64,
}

/// 自动汇总结果（与 `src/types/report.ts` 的 `ReportAggregate` 对齐）
///
/// **关键决策 D-097**：扁平结构（每字段是标量 / Vec），前端 `aggregateToValues`
/// 负责把 Vec 序列化为多行 Markdown 字符串，再喂给模板渲染。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReportAggregate {
    /// 周期起始（YYYY-MM-DD）
    pub period_start: String,
    /// 周期结束（YYYY-MM-DD）
    pub period_end: String,
    /// 报告类型原始值（weekly / monthly / yearly / adhoc）
    pub report_type: String,
    /// 报告类型中文标签（"周报" / "月报" / "年报" / "临时"）
    pub report_type_label: String,
    /// 报告周期键（"2026-W28" / "2026-07" / "2026" / "2026-07-08~14"）
    pub report_period: String,
    /// 生成时间（ISO-8601）
    pub generated_at: String,
    /// 报告作者（暂固定 "我"；A-1：settings 表无 user_name 字段）
    pub author: String,
    // 任务统计
    pub completed_tasks: Vec<TaskSummary>,
    pub in_progress_tasks: Vec<TaskSummary>,
    pub new_tasks: Vec<TaskSummary>,
    pub overdue_tasks: Vec<TaskSummary>,
    pub next_plan_tasks: Vec<TaskSummary>,
    pub task_total: i32,
    pub task_completed: i32,
    /// 完成率（0.0-100.0）
    pub completion_rate: f64,
    // 专注统计
    pub focus_total_minutes: i32,
    pub focus_session_count: i32,
    /// 平均每次专注分钟数
    pub focus_avg_minutes: f64,
    // 能量统计
    /// 平均能量值
    pub energy_avg: f64,
    /// 最高能量日（YYYY-MM-DD）
    pub energy_max_day: Option<String>,
    /// 最低能量日（YYYY-MM-DD）
    pub energy_min_day: Option<String>,
    // 项目 / 收款（仅 project_id 不为 None 时填）
    pub project: Option<ProjectSummary>,
    /// v2.5.2：项目集（全局模式返回所有 active 项目；项目模式返回单个项目包成 1 元素 Vec）
    #[serde(default)]
    pub projects: Vec<ProjectSummary>,
    pub contract_amount: f64,
    pub received_amount: f64,
    pub pending_amount: f64,
    /// 收款率（0.0-100.0）
    pub received_rate: f64,
    // v2.5.5 (T-1038) 收件箱时间统计
    /// 收件箱（project_id = NULL）专注总分钟数
    #[serde(default)]
    pub inbox_focus_minutes: i32,
    /// 收件箱专注占比 0.0-100.0（相对所有项目 + 收件箱的总专注）
    #[serde(default)]
    pub inbox_focus_share: f64,
}
