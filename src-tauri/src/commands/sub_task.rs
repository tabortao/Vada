//! 子任务 IPC 命令

use tauri::State;

use crate::db::models::sub_task::{SubTask, SubTaskInput, SubTaskUpdate};
use crate::services::sub_task_service::SubTaskService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> SubTaskService {
    SubTaskService::new(state.sea.clone())
}

/// 创建子任务
#[tauri::command]
pub async fn sub_task_create(
    state: State<'_, AppState>,
    input: SubTaskInput,
) -> CmdResult<SubTask> {
    service(&state).create(input).await
}

/// 列出任务的所有子任务
#[tauri::command]
pub async fn sub_task_list(
    state: State<'_, AppState>,
    task_id: String,
) -> CmdResult<Vec<SubTask>> {
    service(&state).list(&task_id).await
}

/// 更新子任务
#[tauri::command]
pub async fn sub_task_update(
    state: State<'_, AppState>,
    id: String,
    input: SubTaskUpdate,
) -> CmdResult<SubTask> {
    service(&state).update(&id, input).await
}

/// 切换子任务完成状态
#[tauri::command]
pub async fn sub_task_toggle_complete(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<SubTask> {
    service(&state).toggle_complete(&id).await
}

/// 删除子任务
#[tauri::command]
pub async fn sub_task_delete(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<()> {
    service(&state).delete(&id).await
}