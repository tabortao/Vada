//! 专注会话 IPC 命令（SeaORM 异步）

use tauri::State;

use crate::db::models::focus_session::{FocusFilter, FocusSession, FocusStartInput, FocusStats, FocusStopInput};
use crate::services::focus_service::FocusService;
use crate::utils::error::CmdResult;
use crate::AppState;

/// 开启专注
#[tauri::command]
pub async fn focus_start(
    state: State<'_, AppState>,
    input: FocusStartInput,
) -> CmdResult<FocusSession> {
    FocusService::new(state.sea.clone()).start(input).await
}

/// 结束专注
#[tauri::command]
pub async fn focus_stop(
    state: State<'_, AppState>,
    input: FocusStopInput,
) -> CmdResult<FocusSession> {
    FocusService::new(state.sea.clone()).stop(input).await
}

/// 列出专注记录
#[tauri::command]
pub async fn focus_list(
    state: State<'_, AppState>,
    filter: Option<FocusFilter>,
) -> CmdResult<Vec<FocusSession>> {
    FocusService::new(state.sea.clone())
        .list(filter.unwrap_or_default())
        .await
}

/// 专注统计（今日 / 本周 + 当前运行中）
#[tauri::command]
pub async fn focus_stats(state: State<'_, AppState>) -> CmdResult<FocusStats> {
    FocusService::new(state.sea.clone()).stats().await
}
