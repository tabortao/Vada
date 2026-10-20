//! 任务状态 IPC 命令（T-1071，v2.6.20）
//!
//! 提供：
//! - `task_status_list` - 列出所有状态
//! - `task_status_create` - 新建状态
//! - `task_status_update` - 更新状态
//! - `task_status_delete` - 删除状态
//! - `task_status_reorder` - 批量重排

use tauri::State;

use vada_core::db::models::task_status::{TaskStatus, TaskStatusInput};
use vada_core::services::task_status_service::TaskStatusService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> TaskStatusService {
    TaskStatusService::new(state.sea.clone())
}

#[tauri::command]
pub async fn task_status_list(state: State<'_, AppState>) -> CmdResult<Vec<TaskStatus>> {
    service(&state).list().await
}

#[tauri::command]
pub async fn task_status_create(
    state: State<'_, AppState>,
    input: TaskStatusInput,
) -> CmdResult<TaskStatus> {
    service(&state).create(input).await
}

#[tauri::command]
pub async fn task_status_update(
    state: State<'_, AppState>,
    id: String,
    input: TaskStatusInput,
) -> CmdResult<TaskStatus> {
    service(&state).update(&id, input).await
}

#[tauri::command]
pub async fn task_status_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id).await
}

#[tauri::command]
pub async fn task_status_reorder(
    state: State<'_, AppState>,
    items: Vec<(String, i32)>,
) -> CmdResult<()> {
    service(&state).reorder(items).await
}
