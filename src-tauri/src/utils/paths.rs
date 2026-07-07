use std::path::PathBuf;

use tauri::{AppHandle, Manager};

use crate::AppState;

/// 解析数据目录
///
/// 优先级：用户在 settings 中设置的 data_dir → 应用 local_data_dir
pub fn resolve_data_dir(app: &AppHandle) -> Result<PathBuf, Box<dyn std::error::Error>> {
    // 尝试从已初始化的 settings 读取
    if let Some(state) = app.try_state::<AppState>() {
        let cfg = tauri::async_runtime::block_on(state.settings.get());
        if let Ok(cfg) = cfg {
            if let Some(dir) = cfg.data_dir {
                return Ok(PathBuf::from(dir));
            }
        }
    }

    // 兜底：使用系统 local_data_dir
    let local = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("无法解析本地数据目录: {e}"))?;
    Ok(local)
}
