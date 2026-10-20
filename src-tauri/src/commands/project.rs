//! 项目 IPC 命令（SeaORM 异步）
//!
//! v2.25.0：新增 `project_reorder`（侧边栏 + 项目页拖拽排序）。

use tauri::{Emitter, State};

use vada_core::db::models::project::{Project, ProjectInput, ProjectProgress, ProjectReorderItem};
use vada_core::services::project_service::ProjectService;
use vada_core::utils::error::CmdResult;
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

/// v2.25.0：批量重排项目（拖拽排序）
///
/// - 前端拖拽后用 `computeProjectReorderItems` 计算整体重排序列
/// - service 在事务内逐条 UPDATE sort_order
/// - 仅对 active 项目重排（已归档项目由 status 字段隔离不参与重排）
/// - 完成后 emit `project:updated` 事件触发前端 invalidate
#[tauri::command]
pub async fn project_reorder(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    items: Vec<ProjectReorderItem>,
) -> CmdResult<()> {
    service(&state).reorder(items).await?;
    // emit 一个空 payload 触发前端 invalidate（与 task_reorder 一致）
    let _ = app.emit("project:updated", &());
    Ok(())
}
