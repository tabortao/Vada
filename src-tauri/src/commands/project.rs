use std::sync::Arc;

use tauri::State;

use crate::db::models::project::{Project, ProjectInput, ProjectProgress};
use crate::services::project_service::ProjectService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> ProjectService {
    ProjectService::new(state.db.clone())
}

#[tauri::command]
pub fn project_list(
    state: State<'_, AppState>,
    include_archived: Option<bool>,
) -> CmdResult<Vec<Project>> {
    service(&state).list(include_archived.unwrap_or(false))
}

#[tauri::command]
pub fn project_get(state: State<'_, AppState>, id: String) -> CmdResult<Project> {
    service(&state).get(&id)
}

#[tauri::command]
pub fn project_create(
    state: State<'_, AppState>,
    input: ProjectInput,
) -> CmdResult<Project> {
    let data_dir = state.settings.data_dir();
    let s = service(&state);
    // 把 Arc<DbPool> 传出去不再用 service
    let _ = Arc::clone(&state.db);
    s.create(input, data_dir)
}

#[tauri::command]
pub fn project_update(
    state: State<'_, AppState>,
    id: String,
    input: ProjectInput,
) -> CmdResult<Project> {
    service(&state).update(&id, input)
}

#[tauri::command]
pub fn project_archive(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Project> {
    service(&state).archive(&id, true)
}

#[tauri::command]
pub fn project_unarchive(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Project> {
    service(&state).archive(&id, false)
}

#[tauri::command]
pub fn project_delete(
    state: State<'_, AppState>,
    id: String,
    delete_folder: Option<bool>,
) -> CmdResult<()> {
    service(&state).delete(&id, delete_folder.unwrap_or(false))
}

#[tauri::command]
pub fn project_progress(
    state: State<'_, AppState>,
    project_id: String,
) -> CmdResult<ProjectProgress> {
    service(&state).progress(&project_id)
}
