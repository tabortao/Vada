//! 任务 IPC 命令（SeaORM 异步）

use tauri::{Emitter, State};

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
pub async fn task_complete(app: tauri::AppHandle, state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    let task = service(&state).complete(&id, true).await?;
    // 通知前端刷新任务列表（提醒弹窗完成时主窗口需要感知）
    let _ = app.emit("task:updated", &task);
    Ok(task)
}

#[tauri::command]
pub async fn task_reopen(state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    service(&state).complete(&id, false).await
}

/// 设置任务状态（todo / doing / done / cancelled）
/// 用于下拉选择 / 看板拖拽
#[tauri::command]
pub async fn task_set_status(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    status: String,
) -> CmdResult<Task> {
    let task = service(&state).set_status(&id, &status).await?;
    let _ = app.emit("task:updated", &task);
    Ok(task)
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
