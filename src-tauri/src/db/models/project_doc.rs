//! 项目文档 DTO（与前端 `src/types/projectDoc.ts` 对齐）

use serde::{Deserialize, Serialize};

/// 文档树节点（列表用，不含正文）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDocSummary {
    pub id: String,
    pub project_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub sort_order: i32,
    pub version: i64,
    pub created_at: String,
    pub updated_at: String,
}

/// 文档详情（含 Markdown 正文）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDoc {
    pub id: String,
    pub project_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub content: String,
    pub sort_order: i32,
    pub version: i64,
    pub created_at: String,
    pub updated_at: String,
}

/// 新建文档输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDocCreateInput {
    pub project_id: String,
    #[serde(default)]
    pub parent_id: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
}

/// 保存文档输入（自动保存 / 手动保存 / 冲突覆盖共用）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDocUpdateInput {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub content: String,
    /// 客户端读取到的版本号；不传按服务端当前版本处理（兼容旧调用）
    #[serde(default)]
    pub base_version: Option<i64>,
    /// true = 本次保存额外生成版本快照（手动「保存版本」）
    #[serde(default)]
    pub snapshot: bool,
    /// true = 忽略版本冲突强制覆盖（用户在冲突对话框选择「保留我的修改」）
    #[serde(default)]
    pub force: bool,
}

/// 同级重排输入
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDocReorderInput {
    pub project_id: String,
    #[serde(default)]
    pub parent_id: Option<String>,
    pub ordered_ids: Vec<String>,
}

/// 版本快照元数据（列表用，不含正文）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDocVersion {
    pub id: String,
    pub doc_id: String,
    pub version: i64,
    pub title: String,
    pub content_length: i64,
    pub created_at: String,
}

/// 版本快照详情（含正文，用于预览 / 恢复）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDocVersionDetail {
    pub id: String,
    pub doc_id: String,
    pub version: i64,
    pub title: String,
    pub content: String,
    pub created_at: String,
}

/// 文档关联的任务（文档侧展示「正在推进的工作」）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocTaskLink {
    pub task_id: String,
    pub title: String,
    pub status: String,
    pub priority: i32,
}

/// 任务关联的文档（任务详情面板展示）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskDocLink {
    pub doc_id: String,
    pub title: String,
    pub project_id: String,
    pub updated_at: String,
}
