//! 任务评论 DTO（与前端 `src/types/taskComment.ts` 对齐）

use serde::{Deserialize, Serialize};

/// 任务评论
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskComment {
    pub id: String,
    pub task_id: String,
    pub content: String,
    pub created_at: String,
}

/// 新建评论输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskCommentInput {
    pub task_id: String,
    pub content: String,
}
