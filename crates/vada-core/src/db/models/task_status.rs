use serde::{Deserialize, Serialize};

/// 任务状态 DTO（前端展示用）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskStatus {
    pub id: String,
    /// 稳定标识（英文/拼音）：task.status 实际存储的值
    pub value: String,
    /// 显示名（中文，可改）
    pub label: String,
    /// 图标：emoji 字符 或 "lucide:xxx" 命名空间
    pub icon: Option<String>,
    /// 颜色：hex (#5B5BD6) 或 rgb(...) 等 CSS color
    pub color: String,
    /// 状态类型：active / completed / cancelled
    pub kind: String,
    /// 显示顺序
    pub sort_order: i32,
    /// 系统内置（不可删）
    pub is_system: bool,
    pub created_at: String,
}

/// 新建/编辑任务状态输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskStatusInput {
    /// 编辑时为空 → 后端生成新 UUID；新建时建议传空
    #[serde(default)]
    pub id: Option<String>,
    pub value: String,
    pub label: String,
    #[serde(default)]
    pub icon: Option<String>,
    pub color: String,
    pub kind: String,
    /// 显示顺序（可选；新建时默认追加到末尾）
    #[serde(default)]
    pub sort_order: Option<i32>,
}
