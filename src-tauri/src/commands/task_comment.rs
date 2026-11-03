//! 任务评论 IPC 命令（v2.30.0）

use tauri::State;

use crate::db::models::task_comment::{TaskComment, TaskCommentInput};
use crate::services::task_comment_service::TaskCommentService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> TaskCommentService {
    TaskCommentService::new(state.sea.clone())
}

/// 列出任务的全部评论（旧 → 新）
#[tauri::command]
pub async fn task_comment_list(
    state: State<'_, AppState>,
    task_id: String,
) -> CmdResult<Vec<TaskComment>> {
    service(&state).list(&task_id).await
}

/// 新建任务评论
#[tauri::command]
pub async fn task_comment_create(
    state: State<'_, AppState>,
    input: TaskCommentInput,
) -> CmdResult<TaskComment> {
    service(&state).create(input).await
}

/// 删除任务评论
#[tauri::command]
pub async fn task_comment_delete(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<()> {
    service(&state).delete(&id).await
}
