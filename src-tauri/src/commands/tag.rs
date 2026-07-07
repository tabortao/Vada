//! 标签 IPC 命令（SeaORM 异步）

use tauri::State;

use crate::db::models::tag::{Tag, TagInput};
use crate::services::tag_service::TagService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> TagService {
    TagService::new(state.sea.clone())
}

#[tauri::command]
pub async fn tag_list(state: State<'_, AppState>) -> CmdResult<Vec<Tag>> {
    service(&state).list().await
}

#[tauri::command]
pub async fn tag_create(
    state: State<'_, AppState>,
    input: TagInput,
) -> CmdResult<Tag> {
    service(&state).create(input).await
}

#[tauri::command]
pub async fn tag_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id).await
}
