//! 项目复盘 IPC 命令（SeaORM 异步，v1.9.0）

use tauri::State;

use vada_core::db::models::project_review::{ProjectReview, ProjectReviewFilter, ProjectReviewInput};
use vada_core::services::project_review_service::ProjectReviewService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

/// 列出项目复盘
#[tauri::command]
pub async fn project_review_list(
    state: State<'_, AppState>,
    filter: Option<ProjectReviewFilter>,
) -> CmdResult<Vec<ProjectReview>> {
    ProjectReviewService::new(state.sea.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 按 ID 查询
#[tauri::command]
pub async fn project_review_get(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<ProjectReview> {
    ProjectReviewService::new(state.sea.clone()).get(&id).await
}

/// 创建复盘
#[tauri::command]
pub async fn project_review_create(
    state: State<'_, AppState>,
    input: ProjectReviewInput,
) -> CmdResult<ProjectReview> {
    ProjectReviewService::new(state.sea.clone())
        .create(input)
        .await
}

/// 更新复盘
#[tauri::command]
pub async fn project_review_update(
    state: State<'_, AppState>,
    id: String,
    input: ProjectReviewInput,
) -> CmdResult<ProjectReview> {
    ProjectReviewService::new(state.sea.clone())
        .update(&id, input)
        .await
}

/// 删除复盘
#[tauri::command]
pub async fn project_review_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    ProjectReviewService::new(state.sea.clone()).delete(&id).await
}
