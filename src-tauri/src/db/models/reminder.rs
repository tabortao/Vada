use serde::{Deserialize, Serialize};

/// 提醒 DTO
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskReminder {
    pub id: String,
    pub task_id: String,
    pub remind_at: String,
    pub sub_task_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// 设置提醒输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReminderInput {
    pub task_id: String,
    /// ISO-8601 格式的提醒时间
    pub remind_at: String,
    /// 子任务 ID（子任务提醒时传入）
    pub sub_task_id: Option<String>,
}

/// 稍后提醒输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReminderSnoozeInput {
    pub task_id: String,
    /// 延迟分钟数
    pub delay_minutes: i32,
    /// 子任务 ID（子任务提醒时传入）
    pub sub_task_id: Option<String>,
}

/// 到期提醒数据（推送给前端的结构）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DueReminder {
    pub task_id: String,
    pub task_title: String,
    pub remind_at: String,
    /// 子任务 ID（子任务提醒时非空）
    pub sub_task_id: Option<String>,
    /// 子任务标题（子任务提醒时非空）
    pub sub_task_title: Option<String>,
    /// v2.6.4 / 任务 41-18：应用图标 data URL（base64 编码的 32x32.png）
    /// 前端直接用于 `<img src>`，无需 convertFileSrc 或文件路径解析
    /// （dev / production 一致，因为是编译期嵌入的 const）
    pub app_icon_data_url: String,
}