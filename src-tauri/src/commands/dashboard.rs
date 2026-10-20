//! 工作台 IPC 命令（SeaORM 异步）

use tauri::State;

use vada_core::db::models::common::DashboardStats;
use vada_core::services::dashboard_service::DashboardService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

#[tauri::command]
pub async fn dashboard_stats(state: State<'_, AppState>) -> CmdResult<DashboardStats> {
    DashboardService::new(state.sea.clone()).stats().await
}
