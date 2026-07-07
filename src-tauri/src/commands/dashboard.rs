use tauri::State;

use crate::db::models::common::DashboardStats;
use crate::services::dashboard_service::DashboardService;
use crate::utils::error::CmdResult;
use crate::AppState;

#[tauri::command]
pub fn dashboard_stats(state: State<'_, AppState>) -> CmdResult<DashboardStats> {
    DashboardService::new(state.db.clone()).stats()
}
