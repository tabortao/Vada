//! 复盘 IPC 命令（SeaORM 异步）

use tauri::State;

use vada_core::db::models::review::{Review, ReviewFilter, ReviewInput, ReviewStats};
use vada_core::services::review_service::ReviewService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

/// 创建或更新复盘（按 period_key 幂等）
#[tauri::command]
pub async fn review_upsert(
    state: State<'_, AppState>,
    input: ReviewInput,
) -> CmdResult<Review> {
    ReviewService::new(state.sea.clone())
        .upsert_by_period(input)
        .await
}

/// 显式创建（不做幂等）
#[tauri::command]
pub async fn review_create(
    state: State<'_, AppState>,
    input: ReviewInput,
) -> CmdResult<Review> {
    ReviewService::new(state.sea.clone()).create(input).await
}

/// 按 ID 查询
#[tauri::command]
pub async fn review_get(state: State<'_, AppState>, id: String) -> CmdResult<Review> {
    ReviewService::new(state.sea.clone()).get(&id).await
}

/// 按 (review_type, period_key) 查询
#[tauri::command]
pub async fn review_get_by_period(
    state: State<'_, AppState>,
    review_type: String,
    period_key: String,
) -> CmdResult<Option<Review>> {
    ReviewService::new(state.sea.clone())
        .get_by_period(&review_type, &period_key)
        .await
}

/// 列表查询
#[tauri::command]
pub async fn review_list(
    state: State<'_, AppState>,
    filter: Option<ReviewFilter>,
) -> CmdResult<Vec<Review>> {
    ReviewService::new(state.sea.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 更新（按 ID）
#[tauri::command]
pub async fn review_update(
    state: State<'_, AppState>,
    id: String,
    input: ReviewInput,
) -> CmdResult<Review> {
    ReviewService::new(state.sea.clone()).update(&id, input).await
}

/// 删除
#[tauri::command]
pub async fn review_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    ReviewService::new(state.sea.clone()).delete(&id).await
}

/// 自动统计：周期内任务 / 专注 / 能量
#[tauri::command]
pub async fn review_aggregate(
    state: State<'_, AppState>,
    period_start: String,
    period_end: String,
) -> CmdResult<ReviewStats> {
    ReviewService::new(state.sea.clone())
        .aggregate(&period_start, &period_end)
        .await
}
