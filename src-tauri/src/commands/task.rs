//! 任务 IPC 命令（SeaORM 异步）

use tauri::State;

use crate::db::models::task::{Task, TaskFilter, TaskInput, TaskUpdate};
use crate::services::task_service::TaskService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> TaskService {
    TaskService::new(state.sea.clone())
}

#[tauri::command]
pub async fn task_list(
    state: State<'_, AppState>,
    filter: Option<TaskFilter>,
) -> CmdResult<Vec<Task>> {
    service(&state).list(filter.unwrap_or_default()).await
}

#[tauri::command]
pub async fn task_get(state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    service(&state).get(&id).await
}

#[tauri::command]
pub async fn task_create(
    state: State<'_, AppState>,
    input: TaskInput,
) -> CmdResult<Task> {
    service(&state).create(input).await
}

#[tauri::command]
pub async fn task_update(
    state: State<'_, AppState>,
    id: String,
    input: TaskUpdate,
) -> CmdResult<Task> {
    service(&state).update(&id, input).await
}

#[tauri::command]
pub async fn task_complete(state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    service(&state).complete(&id, true).await
}

#[tauri::command]
pub async fn task_reopen(state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    service(&state).complete(&id, false).await
}

#[tauri::command]
pub async fn task_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id).await
}

#[tauri::command]
pub async fn task_move(
    state: State<'_, AppState>,
    id: String,
    project_id: Option<String>,
) -> CmdResult<Task> {
    service(&state).move_to_project(&id, project_id).await
}
