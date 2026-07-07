use tauri::State;

use crate::db::models::task::{Task, TaskFilter, TaskInput, TaskUpdate};
use crate::services::task_service::TaskService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> TaskService {
    TaskService::new(state.db.clone())
}

#[tauri::command]
pub fn task_list(
    state: State<'_, AppState>,
    filter: Option<TaskFilter>,
) -> CmdResult<Vec<Task>> {
    service(&state).list(filter.unwrap_or_default())
}

#[tauri::command]
pub fn task_get(state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    service(&state).get(&id)
}

#[tauri::command]
pub fn task_create(
    state: State<'_, AppState>,
    input: TaskInput,
) -> CmdResult<Task> {
    service(&state).create(input)
}

#[tauri::command]
pub fn task_update(
    state: State<'_, AppState>,
    id: String,
    input: TaskUpdate,
) -> CmdResult<Task> {
    service(&state).update(&id, input)
}

#[tauri::command]
pub fn task_complete(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Task> {
    service(&state).complete(&id, true)
}

#[tauri::command]
pub fn task_reopen(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<Task> {
    service(&state).complete(&id, false)
}

#[tauri::command]
pub fn task_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id)
}

#[tauri::command]
pub fn task_move(
    state: State<'_, AppState>,
    id: String,
    project_id: Option<String>,
) -> CmdResult<Task> {
    service(&state).move_to_project(&id, project_id)
}
