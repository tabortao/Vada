//! 子任务 DTO 模型

use serde::{Deserialize, Serialize};

/// 子任务输出（前端展示用）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubTask {
    pub id: String,
    pub task_id: String,
    pub title: String,
    pub is_completed: bool,
    pub sort_order: i32,
    pub created_at: String,
    pub updated_at: String,
}

/// 子任务创建输入
#[derive(Debug, Clone, Deserialize)]
pub struct SubTaskInput {
    pub task_id: String,
    pub title: String,
}

/// 子任务更新输入
#[derive(Debug, Clone, Deserialize)]
pub struct SubTaskUpdate {
    pub title: Option<String>,
    pub is_completed: Option<bool>,
    pub sort_order: Option<i32>,
}