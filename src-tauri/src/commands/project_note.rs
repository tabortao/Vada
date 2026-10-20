//! 项目备注 IPC 命令（SeaORM 异步，v1.9.0）

use tauri::State;

use vada_core::db::models::project_note::{ProjectNote, ProjectNoteFilter, ProjectNoteInput};
use vada_core::services::project_note_service::ProjectNoteService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

/// 列出项目备注
#[tauri::command]
pub async fn project_note_list(
    state: State<'_, AppState>,
    filter: Option<ProjectNoteFilter>,
) -> CmdResult<Vec<ProjectNote>> {
    ProjectNoteService::new(state.sea.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 按 ID 查询
#[tauri::command]
pub async fn project_note_get(state: State<'_, AppState>, id: String) -> CmdResult<ProjectNote> {
    ProjectNoteService::new(state.sea.clone()).get(&id).await
}

/// 创建备注
#[tauri::command]
pub async fn project_note_create(
    state: State<'_, AppState>,
    input: ProjectNoteInput,
) -> CmdResult<ProjectNote> {
    ProjectNoteService::new(state.sea.clone()).create(input).await
}

/// 更新备注
#[tauri::command]
pub async fn project_note_update(
    state: State<'_, AppState>,
    id: String,
    input: ProjectNoteInput,
) -> CmdResult<ProjectNote> {
    ProjectNoteService::new(state.sea.clone())
        .update(&id, input)
        .await
}

/// 删除备注
#[tauri::command]
pub async fn project_note_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    ProjectNoteService::new(state.sea.clone()).delete(&id).await
}
