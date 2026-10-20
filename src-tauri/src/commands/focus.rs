//! 专注会话 IPC 命令（SeaORM 异步）

use tauri::{AppHandle, Emitter, State};

use vada_core::db::models::focus_session::{FocusFilter, FocusSession, FocusStartInput, FocusStats, FocusStopInput};
use vada_core::services::focus_service::FocusService;
use vada_core::utils::error::CmdResult;
use crate::AppState;

/// 开启专注（v2.2.5：创建 session 后直接弹出悬浮球，不依赖前端 openFloatingBall）
#[tauri::command]
pub async fn focus_start(
    state: State<'_, AppState>,
    app: AppHandle,
    input: FocusStartInput,
) -> CmdResult<FocusSession> {
    let session = FocusService::new(state.sea.clone()).start(input).await?;
    // 在后端直接弹出悬浮球窗口，确保 session 创建和悬浮球弹出在同一个 IPC 调用中完成
    let _ = crate::commands::floating_ball::show_floating_ball(&app);
    Ok(session)
}

/// 结束专注
#[tauri::command]
pub async fn focus_stop(
    state: State<'_, AppState>,
    app: AppHandle,
    input: FocusStopInput,
) -> CmdResult<FocusSession> {
    let result = FocusService::new(state.sea.clone()).stop(input).await;
    // v2.2.8：通知前端（主窗口）任务时间已更新，使其失效缓存并刷新
    // 「任务花费时间」显示。悬浮球子窗口无 QueryClient，无法自行失效。
    if result.is_ok() {
        let _ = app.emit("focus:stopped", ());
    }
    result
}

/// 暂停专注（v1.5.0）
#[tauri::command]
pub async fn focus_pause(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<FocusSession> {
    FocusService::new(state.sea.clone()).pause(&id).await
}

/// 恢复专注（v1.5.0）
#[tauri::command]
pub async fn focus_resume(
    state: State<'_, AppState>,
    id: String,
) -> CmdResult<FocusSession> {
    FocusService::new(state.sea.clone()).resume(&id).await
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
