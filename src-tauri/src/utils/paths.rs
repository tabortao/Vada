use std::path::PathBuf;

use tauri::{AppHandle, Manager};

use crate::AppState;

/// 解析数据目录
///
/// 优先级：用户在 settings 中设置的 data_dir → `%APPDATA%/Vada`（Windows Roaming AppData）
///
/// 变更背景（T-3017 / v2.11.10）：
/// - 原实现用 `app_local_data_dir()` 兜底，路径形如
///   `C:\Users\<User>\AppData\Local\com.vada.studio\`
/// - 该目录下混入了 EBWebView 缓存、Crashpad 等非业务数据，定位/备份时不直观
/// - 现改为 `data_dir()` 拿 Roaming AppData 根目录，再追加 `Vada/`
///   → 路径形如 `C:\Users\<User>\AppData\Roaming\Vada\`
///   与用户认知（"Vada 数据目录"）一致，方便 OneDrive 等同步盘定向同步
pub fn resolve_data_dir(app: &AppHandle) -> Result<PathBuf, Box<dyn std::error::Error>> {
    // 尝试从已初始化的 settings 读取（用户在设置页选过的目录优先级最高）
    if let Some(state) = app.try_state::<AppState>() {
        let cfg = tauri::async_runtime::block_on(state.settings.get());
        if let Ok(cfg) = cfg {
            if let Some(dir) = cfg.data_dir {
                return Ok(PathBuf::from(dir));
            }
        }
    }

    // 兜底：使用系统 data_dir（Windows 为 %APPD% / Roaming）根目录 + "Vada"
    // Tauri 2.x 的 `data_dir()` 跨平台语义：
    //   - Windows: `{FOLDERID_RoamingAppData}` → `C:\Users\<User>\AppData\Roaming`
    //   - macOS:   `$HOME/Library/Application Support`
    //   - Linux:   `${XDG_DATA_HOME}` 或 `$HOME/.local/share`
    let user_data_root = app
        .path()
        .data_dir()
        .map_err(|e| format!("无法解析用户数据目录: {e}"))?;
    Ok(user_data_root.join("Vada"))
}
