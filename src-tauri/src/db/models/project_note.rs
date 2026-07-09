//! `project_notes` 表 DTO

use serde::{Deserialize, Serialize};

/// 项目备注 DTO（与前端 `src/types/projectNote.ts` 对齐）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectNote {
    pub id: String,
    pub project_id: String,
    pub content: String,
    pub created_at: String,
    pub updated_at: String,
}

/// 创建 / 更新备注输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectNoteInput {
    pub project_id: String,
    #[serde(default)]
    pub content: String,
}

/// 备注过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectNoteFilter {
    #[serde(default)]
    pub project_id: Option<String>,
}
