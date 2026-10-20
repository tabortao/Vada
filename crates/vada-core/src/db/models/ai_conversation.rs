//! AI 会话 DTO（v2.11.0 T-3005）
//!
//! 与前端 `types/ai.ts` 对齐：AI 多对话历史的 CRUD 入参 / 返回值。
//!
//! 数据模型：
//! - `Conversation` 一次完整对话（标题 + 系统快照 + 归档状态 + 时间）
//! - `ConversationInput` 创建入参（仅 title，其余由后端生成）
//! - `ConversationUpdate` 更新入参（仅 title / archived 可改）
//! - `ConversationWithMeta` 带统计信息的会话（消息数等）
//! - `ConversationFilter` 列表过滤

use serde::{Deserialize, Serialize};

/// 消息角色枚举（与 ai_messages.role 字段对齐）
pub const MESSAGE_ROLES: &[&str] = &["user", "assistant", "system", "tool"];

/// 会话 DTO（与前端 `AiConversation` 对齐）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Conversation {
    pub id: String,
    pub title: String,
    pub system_snapshot: Option<String>,
    pub provider: String,
    pub archived: i32,
    pub created_at: String,
    pub updated_at: String,
}

/// 创建会话入参
///
/// `system_snapshot` 由后端在创建时自动填入（拼装 soul+memory+skill）；
/// 前端只传 `title` 即可。
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ConversationInput {
    #[serde(default)]
    pub title: String,
}

/// 更新会话入参（双 Option 语义）
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ConversationUpdate {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub archived: Option<i32>,
}

/// 列表过滤入参
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ConversationFilter {
    /// 是否包含归档（默认 false）
    #[serde(default)]
    pub include_archived: bool,
    /// 限定 provider（None=全部）
    #[serde(default)]
    pub provider: Option<String>,
}

/// 带统计信息的会话（侧边栏列表用：含消息数 + 最后一条预览）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversationWithMeta {
    #[serde(flatten)]
    pub conversation: Conversation,
    /// 该会话的消息总数
    pub message_count: i64,
    /// 最后一条 user 消息内容（≤ 60 字，侧边栏预览）
    pub last_user_preview: Option<String>,
}

/// 自动从 user 消息截取的标题前缀长度
pub const AUTO_TITLE_PREFIX: usize = 20;
