//! `project_reviews` 表 DTO

use serde::{Deserialize, Serialize};

/// 项目复盘 DTO（与前端 `src/types/projectReview.ts` 对齐）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectReview {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub content: String,
    pub mood: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// 创建 / 更新复盘输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectReviewInput {
    pub project_id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub mood: Option<String>,
}

/// 复盘过滤
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectReviewFilter {
    #[serde(default)]
    pub project_id: Option<String>,
}
