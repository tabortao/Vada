use serde::{Deserialize, Serialize};

/// 提醒 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskReminder {
    pub id: String,
    pub task_id: String,
    pub remind_at: String,
    pub created_at: String,
    pub updated_at: String,
}

/// 设置提醒输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReminderInput {
    pub task_id: String,
    /// ISO-8601 格式的提醒时间
    pub remind_at: String,
}

/// 稍后提醒输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReminderSnoozeInput {
    pub task_id: String,
    /// 延迟分钟数
    pub delay_minutes: i32,
}

/// 到期提醒数据（推送给前端的结构）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DueReminder {
    pub task_id: String,
    pub task_title: String,
    pub remind_at: String,
}