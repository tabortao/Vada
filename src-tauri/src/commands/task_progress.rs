//! 任务进展记录 IPC 命令（v2.30.7）

use tauri::State;

use crate::db::models::task_progress_log::{
    TaskProgressLog, TaskProgressLogInput, TaskProgressLogUpdate,
};
use crate::services::task_progress_service::TaskProgressService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> TaskProgressService {
    TaskProgressService::new(state.sea.clone())
}

/// 列出任务的进展记录（新 → 旧）
#[tauri::command]
pub async fn task_progress_log_list(
    state: State<'_, AppState>,
    task_id: String,
) -> CmdResult<Vec<TaskProgressLog>> {
    service(&state).list(&task_id).await
}

/// 记录一条进展
#[tauri::command]
pub async fn task_progress_log_create(
    state: State<'_, AppState>,
    input: TaskProgressLogInput,
) -> CmdResult<TaskProgressLog> {
    service(&state).create(input).await
}

/// 编辑进展内容
#[tauri::command]
pub async fn task_progress_log_update(
    state: State<'_, AppState>,
    id: String,
    input: TaskProgressLogUpdate,
) -> CmdResult<TaskProgressLog> {
    service(&state).update(&id, input).await
}

/// 删除进展
#[tauri::command]
pub async fn task_progress_log_delete(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<()> {
    service(&state).delete(&id).await
}
