//! v2.11.0 T-3003：AI 记忆 IPC 命令
//!
//! - `ai_memory_list`        列表（带过滤）
//! - `ai_memory_get`         按 ID 查询
//! - `ai_memory_create`      创建
//! - `ai_memory_update`      部分更新
//! - `ai_memory_delete`      删除
//! - `ai_memory_set_enabled` 启用/禁用
//! - `ai_memory_kind_stats`  按 kind 聚合（侧边栏用）
//! - `ai_memory_prompt_items` 查看当前会自动注入的清单
//! - `ai_memory_meta`        记忆系统元信息（kinds / sources / 注入上限）

use tauri::State;

use vada_core::db::models::ai_memory::{
    AiMemory, AiMemoryFilter, AiMemoryInput, AiMemoryKindStats, AiMemoryPromptItem,
    AiMemoryUpdate, MEMORY_KINDS, MEMORY_SOURCES,
};
use vada_core::services::ai_memory_service::{AiMemoryService, MAX_INJECT_CHARS, MAX_INJECT_COUNT};
use vada_core::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> AiMemoryService {
    AiMemoryService::new(state.sea.clone())
}

#[tauri::command]
pub async fn ai_memory_list(
    state: State<'_, AppState>,
    filter: Option<AiMemoryFilter>,
) -> CmdResult<Vec<AiMemory>> {
    service(&state)
        .list(filter.unwrap_or_default())
        .await
}

#[tauri::command]
pub async fn ai_memory_get(state: State<'_, AppState>, id: String) -> CmdResult<AiMemory> {
    service(&state).get(&id).await
}

#[tauri::command]
pub async fn ai_memory_create(
    state: State<'_, AppState>,
    input: AiMemoryInput,
) -> CmdResult<AiMemory> {
    service(&state).create(input).await
}

#[tauri::command]
pub async fn ai_memory_update(
    state: State<'_, AppState>,
    id: String,
    input: AiMemoryUpdate,
) -> CmdResult<AiMemory> {
    service(&state).update(&id, input).await
}

#[tauri::command]
pub async fn ai_memory_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id).await
}

#[tauri::command]
pub async fn ai_memory_set_enabled(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> CmdResult<AiMemory> {
    service(&state).set_enabled(&id, enabled).await
}

#[tauri::command]
pub async fn ai_memory_kind_stats(
    state: State<'_, AppState>,
) -> CmdResult<Vec<AiMemoryKindStats>> {
    service(&state).kind_stats().await
}

#[tauri::command]
pub async fn ai_memory_prompt_items(
    state: State<'_, AppState>,
) -> CmdResult<Vec<AiMemoryPromptItem>> {
    service(&state).list_prompt_items().await
}

/// 记忆系统元信息
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiMemoryMeta {
    pub kinds: Vec<&'static str>,
    pub sources: Vec<&'static str>,
    pub max_inject_count: usize,
    pub max_inject_chars: usize,
}

#[tauri::command]
pub fn ai_memory_meta() -> CmdResult<AiMemoryMeta> {
    Ok(AiMemoryMeta {
        kinds: MEMORY_KINDS.to_vec(),
        sources: MEMORY_SOURCES.to_vec(),
        max_inject_count: MAX_INJECT_COUNT,
        max_inject_chars: MAX_INJECT_CHARS,
    })
}
