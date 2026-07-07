use serde::{Deserialize, Serialize};

/// Dashboard 统计
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardStats {
    /// 进行中项目数
    pub active_projects: i64,
    /// 今日待办
    pub today_todo: i64,
    /// 今日已完成
    pub today_done: i64,
    /// 逾期任务
    pub overdue_tasks: i64,
    /// 本周完成
    pub week_done: i64,
    /// 项目总览
    pub project_summaries: Vec<ProjectSummary>,
    /// 今日待办列表（最多 8 条）
    pub today_todo_list: Vec<TaskListItem>,
    /// 最近动态（最多 10 条）
    pub recent_activities: Vec<ActivityItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub phase: String,
    pub project_type: String,
    pub progress: ProjectProgressInfo,
    pub todo_count: i64,
    pub overdue_count: i64,
    pub week_task_count: i64,
    pub end_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectProgressInfo {
    pub total: i64,
    pub completed: i64,
    pub completion_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskListItem {
    pub id: String,
    pub title: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub due_date: Option<String>,
    pub priority: i32,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivityItem {
    pub id: String,
    pub title: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub kind: String, // "task_created" | "task_completed" | "task_updated"
    pub at: String,
}
