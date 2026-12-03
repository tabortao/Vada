use serde::{Deserialize, Serialize};

/// 任务状态（M1 预留字段）
#[allow(dead_code)]
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TaskStatus {
    Todo,
    Doing,
    Done,
    Cancelled,
}

#[allow(dead_code)]
impl TaskStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            TaskStatus::Todo => "todo",
            TaskStatus::Doing => "doing",
            TaskStatus::Done => "done",
            TaskStatus::Cancelled => "cancelled",
        }
    }
    pub fn label(&self) -> &'static str {
        match self {
            TaskStatus::Todo => "待办",
            TaskStatus::Doing => "进行中",
            TaskStatus::Done => "已完成",
            TaskStatus::Cancelled => "已取消",
        }
    }
}

/// 任务 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: String,
    pub project_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub priority: i32,
    pub status: String,
    pub due_date: Option<String>,
    pub started_at: Option<String>,
    pub completed_at: Option<String>,
    pub estimated_minutes: Option<i32>,
    pub actual_minutes: Option<i32>,
    pub is_favorite: bool,
    pub inbox: bool,
    pub created_at: String,
    pub updated_at: String,
    pub tag_ids: Vec<String>,
    /// v2.18.0：软删除时间戳（NULL = 未删除；非空 = 已进垃圾桶）
    pub deleted_at: Option<String>,
    /// v2.20.0：手动排序值（同组内按升序排列；新建任务 = 同组 MAX+1）
    pub sort_order: i32,
    /// v2.30.7：完成进度（0-100，默认 0）
    pub progress: i32,
}

/// 创建任务输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskInput {
    pub title: String,
    pub project_id: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default = "default_priority")]
    pub priority: i32,
    #[serde(default)]
    pub due_date: Option<String>,
    /// 开始时间：不传则由后端默认为创建时间（now_iso）
    #[serde(default)]
    pub started_at: Option<String>,
    #[serde(default)]
    pub estimated_minutes: Option<i32>,
    #[serde(default)]
    pub is_favorite: bool,
    #[serde(default)]
    pub inbox: bool,
    #[serde(default)]
    pub tag_ids: Vec<String>,
}

fn default_priority() -> i32 {
    2
}

/// 更新任务输入（所有字段可选）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TaskUpdate {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub priority: Option<i32>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub due_date: Option<String>,
    /// 开始时间：传字符串则更新（与 due_date 一致）
    #[serde(default)]
    pub started_at: Option<String>,
    #[serde(default)]
    pub estimated_minutes: Option<i32>,
    #[serde(default)]
    pub is_favorite: Option<bool>,
    #[serde(default)]
    pub inbox: Option<bool>,
    #[serde(default)]
    pub tag_ids: Option<Vec<String>>,
    /// v2.20.0：手动排序值（前端拖拽后调用 task_reorder 批量更新；单条 update 也支持）
    #[serde(default)]
    pub sort_order: Option<i32>,
    /// v2.30.7：完成进度（0-100；service 侧 clamp，任务详情进度条写入）
    #[serde(default)]
    pub progress: Option<i32>,
    // ===== v2.35.0：清空语义（Option 无法区分「未传」与「传 null」）=====
    /// 为 true 时清空描述（优先于 `description`）
    #[serde(default)]
    pub clear_description: Option<bool>,
    /// 为 true 时清空截止时间（优先于 `due_date`）
    #[serde(default)]
    pub clear_due_date: Option<bool>,
    /// 为 true 时清空项目并回到收件箱（同时 `inbox = 1`）
    #[serde(default)]
    pub clear_project_id: Option<bool>,
}

/// 任务查询过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TaskFilter {
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    /// 多状态过滤（`status_in` 优先于 `status`）。
    /// 用于 MCP list_tasks 的「active（未完成）」等聚合别名查询：
    /// AI 传 `status="active"` → 服务端映射为 `["doing","short_term","long_term"]` 写入此字段。
    #[serde(default)]
    pub status_in: Option<Vec<String>>,
    #[serde(default)]
    pub priority: Option<i32>,
    #[serde(default)]
    pub inbox: Option<bool>,
    #[serde(default)]
    pub tag_id: Option<String>,
    /// v2.19.0：多标签筛选（层级展开后传入）。
    ///
    /// - `tag_ids` 优先于 `tag_id`（同时设置时按 `tag_ids` 过滤）
    /// - 空数组 `Some(vec![])` 视为不应用过滤
    /// - 用途：侧边栏点击一级标签 → 展开为 `[primary_id, ...child_ids]` 一次性过滤
    /// - 向后兼容：CLI `--tag-id` 与 MCP `list_tasks.tag_id` 仍走单值字段
    #[serde(default)]
    pub tag_ids: Option<Vec<String>>,
    #[serde(default)]
    pub search: Option<String>,
    #[serde(default)]
    pub due_before: Option<String>,
    #[serde(default)]
    pub due_after: Option<String>,
    /// v2.18.0：是否仅查垃圾桶（软删除）任务
    ///
    /// - `None` / `Some(false)`：默认仅返回 `deleted_at IS NULL`（向后兼容）
    /// - `Some(true)`：仅返回 `deleted_at IS NOT NULL`（垃圾桶视图）
    #[serde(default)]
    pub deleted: Option<bool>,
}

/// v2.16.0 T-3064：侧边栏 5 视图任务数量统计
///
/// 用途：TasksSecondaryPanel 显示 5 个视图（全部任务 / 今天 / 本周 / 收件箱 / 进行中）的
/// 任务数量徽章。一次查询返回所有数量，避免前端 5 次 N+1 轮询。
///
/// 状态过滤策略：
/// - **all / today / week / inbox**：仅统计**未完成**任务（active 类：doing / short_term / long_term）
/// - **doing**：仅统计 `status = "doing"`（不分是否完成，与"进行中"语义对齐）
///
/// 日期过滤策略（v2.16.0 T-3064）：
/// - **今天 / 本周**：按**本地时区**计算（`chrono::Local`），与 UI 顶部日期一致
/// - due_date 提取用 `substr(due_date, 1, 10)`：兼容 `2026-07-25T14:44`（本地）
///   与 `2026-07-25T06:44:00Z`（UTC）两种格式的字符串头 10 位
///
/// v2.18.0 扩展：新增 `completed`（已完成视图）和 `trashed`（垃圾桶视图）两个计数
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TaskViewCounts {
    /// 全部未完成任务数
    pub all: i64,
    /// 今天到期的未完成任务数（本地时区）
    pub today: i64,
    /// 本周（周一到周日）到期的未完成任务数（本地时区）
    pub week: i64,
    /// 收件箱中未完成任务数
    pub inbox: i64,
    /// 状态为「进行中」的任务数（doing）
    pub doing: i64,
    /// v2.18.0：已完成任务数（status='done' 且 deleted_at IS NULL）
    pub completed: i64,
    /// v2.18.0：垃圾桶中的任务数（deleted_at IS NOT NULL）
    pub trashed: i64,
}

/// v2.20.0：任务批量重排条目（与 `TagReorderItem` 同模式）
///
/// - 前端拖拽后用 `computeTaskReorderItems` 计算整体重排序列
/// - service::reorder 在事务内逐条 UPDATE sort_order
/// - 仅同组内重排（前端 DndContext 限制，service 不再校验）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskReorderItem {
    pub id: String,
    pub sort_order: i32,
}
