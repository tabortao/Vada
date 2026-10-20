//! 标签 IPC 命令（SeaORM 异步）
//!
//! v2.6.23 T-1075：新增 `tag_update / tag_reorder / tag_set_pinned` 3 个命令。

use tauri::State;

use vada_core::db::models::tag::{Tag, TagInput, TagReorderItem, TagUpdate};
use vada_core::services::tag_service::TagService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> TagService {
    TagService::new(state.sea.clone())
}

#[tauri::command]
pub async fn tag_list(state: State<'_, AppState>) -> CmdResult<Vec<Tag>> {
    service(&state).list().await
}

#[tauri::command]
pub async fn tag_create(state: State<'_, AppState>, input: TagInput) -> CmdResult<Tag> {
    service(&state).create(input).await
}

/// v2.6.23 T-1075：部分更新标签
#[tauri::command]
pub async fn tag_update(
    state: State<'_, AppState>,
    id: String,
    input: TagUpdate,
) -> CmdResult<Tag> {
    service(&state).update(&id, input).await
}

#[tauri::command]
pub async fn tag_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id).await
}

/// v2.6.23 T-1075：批量重排
#[tauri::command]
pub async fn tag_reorder(
    state: State<'_, AppState>,
    items: Vec<TagReorderItem>,
) -> CmdResult<()> {
    service(&state).reorder(items).await
}

/// v2.6.23 T-1075：切换置顶
#[tauri::command]
pub async fn tag_set_pinned(
    state: State<'_, AppState>,
    id: String,
    pinned: bool,
) -> CmdResult<Tag> {
    service(&state).set_pinned(&id, pinned).await
}
