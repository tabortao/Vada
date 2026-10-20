//! v2.11.0 T-3005：AI 多对话历史 IPC 命令
//!
//! ## 会话
//! - `ai_conversation_list`          列表（带统计信息：消息数 + 最后 user 预览）
//! - `ai_conversation_get`           按 ID 查询
//! - `ai_conversation_create`        创建会话（可选 title）
//! - `ai_conversation_rename`        重命名
//! - `ai_conversation_delete`        删除（级联删消息）
//! - `ai_conversation_archive`       归档 / 取消归档
//! - `ai_conversation_meta`          元信息（系统常数）
//!
//! ## 消息
//! - `ai_conversation_messages`      列出某会话的所有消息
//! - `ai_conversation_append_message` 追加消息
//! - `ai_conversation_delete_message` 删除单条消息
//!
//! ## 上下文
//! - `ai_conversation_compress`      手动触发压缩（自动压缩由 ai_chat 内部处理）

use tauri::State;

use vada_core::db::models::ai_conversation::{
    Conversation, ConversationFilter, ConversationInput, ConversationUpdate,
    ConversationWithMeta,
};
use vada_core::db::models::ai_message::{Message, MessageInput};
use vada_core::services::ai_conversation_service::{
    AiConversationService, COMPRESS_BATCH, COMPRESS_THRESHOLD, MAX_HISTORY_MESSAGES,
    PREVIEW_CHARS,
};
use vada_core::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> AiConversationService {
    AiConversationService::new(state.sea.clone())
}

// ============================================================
// 会话
// ============================================================

#[tauri::command]
pub async fn ai_conversation_list(
    state: State<'_, AppState>,
    include_archived: Option<bool>,
) -> CmdResult<Vec<ConversationWithMeta>> {
    let filter = ConversationFilter {
        include_archived: include_archived.unwrap_or(false),
        provider: None,
    };
    service(&state).list_with_meta(filter).await
}

#[tauri::command]
pub async fn ai_conversation_get(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Conversation> {
    service(&state).get(&id).await
}

#[tauri::command]
pub async fn ai_conversation_create(
    state: State<'_, AppState>,
    title: Option<String>,
    provider: Option<String>,
) -> CmdResult<Conversation> {
    let input = ConversationInput {
        title: title.unwrap_or_default(),
    };
    service(&state).create(input, provider.as_deref()).await
}

#[tauri::command]
pub async fn ai_conversation_rename(
    state: State<'_, AppState>,
    id: String,
    title: String,
) -> CmdResult<Conversation> {
    let update = ConversationUpdate {
        title: Some(title),
        archived: None,
    };
    service(&state).update(&id, update).await
}

#[tauri::command]
pub async fn ai_conversation_delete(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<()> {
    service(&state).delete(&id).await
}

#[tauri::command]
pub async fn ai_conversation_archive(
    state: State<'_, AppState>,
    id: String,
    archived: bool,
) -> CmdResult<Conversation> {
    service(&state).archive(&id, archived).await
}

/// 元信息（前端展示"自动压缩阈值"等）
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiConversationMeta {
    pub compress_threshold: usize,
    pub compress_batch: usize,
    pub max_history_messages: usize,
    pub preview_chars: usize,
}

#[tauri::command]
pub fn ai_conversation_meta() -> CmdResult<AiConversationMeta> {
    Ok(AiConversationMeta {
        compress_threshold: COMPRESS_THRESHOLD,
        compress_batch: COMPRESS_BATCH,
        max_history_messages: MAX_HISTORY_MESSAGES,
        preview_chars: PREVIEW_CHARS,
    })
}

// ============================================================
// 消息
// ============================================================

#[tauri::command]
pub async fn ai_conversation_messages(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Vec<Message>> {
    service(&state).list_messages(&id).await
}

#[tauri::command]
pub async fn ai_conversation_append_message(
    state: State<'_, AppState>,
    id: String,
    msg: MessageInput,
) -> CmdResult<Message> {
    service(&state).append_message(&id, msg).await
}

#[tauri::command]
pub async fn ai_conversation_delete_message(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<()> {
    service(&state).delete_message(&id).await
}

// ============================================================
// 上下文
// ============================================================

#[tauri::command]
pub async fn ai_conversation_compress(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<bool> {
    service(&state).compress_if_needed(&id).await
}
