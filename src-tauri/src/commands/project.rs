//! 项目 IPC 命令（SeaORM 异步）

use tauri::State;

use crate::db::models::project::{Project, ProjectInput, ProjectProgress};
use crate::services::project_service::ProjectService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> ProjectService {
    ProjectService::new(state.sea.clone())
}

#[tauri::command]
pub async fn project_list(
    state: State<'_, AppState>,
    include_archived: Option<bool>,
    search: Option<String>,
) -> CmdResult<Vec<Project>> {
    service(&state)
        .list(include_archived.unwrap_or(false), search.as_deref())
        .await
}

#[tauri::command]
pub async fn project_get(state: State<'_, AppState>, id: String) -> CmdResult<Project> {
    service(&state).get(&id).await
}

#[tauri::command]
pub async fn project_create(
    state: State<'_, AppState>,
    input: ProjectInput,
) -> CmdResult<Project> {
    let data_dir = state.settings.data_dir();
    service(&state).create(input, data_dir).await
}

#[tauri::command]
pub async fn project_update(
    state: State<'_, AppState>,
    id: String,
    input: ProjectInput,
) -> CmdResult<Project> {
    service(&state).update(&id, input).await
}

#[tauri::command]
pub async fn project_archive(state: State<'_, AppState>, id: String) -> CmdResult<Project> {
    service(&state).archive(&id, true).await
}

#[tauri::command]
pub async fn project_unarchive(state: State<'_, AppState>, id: String) -> CmdResult<Project> {
    service(&state).archive(&id, false).await
}

#[tauri::command]
pub async fn project_delete(
    state: State<'_, AppState>,
    id: String,
    delete_folder: Option<bool>,
) -> CmdResult<()> {
    service(&state)
        .delete(&id, delete_folder.unwrap_or(false))
        .await
}

#[tauri::command]
pub async fn project_progress(
    state: State<'_, AppState>,
    project_id: String,
) -> CmdResult<ProjectProgress> {
    service(&state).progress(&project_id).await
}
