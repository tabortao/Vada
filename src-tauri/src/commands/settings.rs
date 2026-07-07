//! 设置 IPC 命令（SeaORM 异步）

use tauri::State;

use crate::db::models::settings::Settings;
use crate::utils::error::CmdResult;
use crate::AppState;

#[tauri::command]
pub async fn settings_get(state: State<'_, AppState>) -> CmdResult<Settings> {
    state.settings.get().await
}

#[tauri::command]
pub async fn settings_update(
    state: State<'_, AppState>,
    settings: Settings,
) -> CmdResult<Settings> {
    state.settings.update(settings).await
}

#[tauri::command]
pub async fn settings_open_data_dir(state: State<'_, AppState>) -> CmdResult<String> {
    Ok(state.settings.data_dir().to_string_lossy().to_string())
}
