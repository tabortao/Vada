//! 数据目录解析
//!
//! GPUI 重写分支 / 2026-10-20：workspace 化后本模块只保留**纯函数**——
//! 带 `AppHandle` 的 [`resolve_data_dir`] 已随 Tauri 壳层迁移（见 `src-tauri/src/lib.rs`），
//! 本 crate 不依赖 Tauri，GPUI 版直接复用 [`resolve_data_dir_fallback`]。

use std::path::PathBuf;

/// 兜底数据目录解析（纯函数，无 Tauri / AppState 依赖，GPUI 版直接复用）
///
/// `%APPDATA%/Vada`：
/// - Windows: `C:\Users\<User>\AppData\Roaming\Vada`
/// - macOS:   `$HOME/Library/Application Support/Vada`
/// - Linux:   `${XDG_DATA_HOME}/Vada` 或 `$HOME/.local/share/Vada`
///
/// `dirs::data_dir()` 与 Tauri `path().data_dir()` 语义一致（同一系统 API）。
///
/// 变更背景（T-3017 / v2.11.10）：不再使用 `app_local_data_dir()` 兜底
/// （路径混入 EBWebView 缓存等非业务数据），改用 Roaming 根目录 + `Vada/`，
/// 与用户认知（"Vada 数据目录"）一致，方便同步盘定向同步。
pub fn resolve_data_dir_fallback() -> Result<PathBuf, Box<dyn std::error::Error>> {
    let user_data_root =
        dirs::data_dir().ok_or("无法解析用户数据目录（dirs::data_dir 返回 None）")?;
    Ok(user_data_root.join("Vada"))
}

#[cfg(test)]
mod tests {
    //! 兜底路径必须以 `Vada` 结尾（跨平台断言；父目录随 OS 变化不硬编码）

    #[test]
    fn fallback_ends_with_vada() {
        let dir = super::resolve_data_dir_fallback().expect("应能解析兜底数据目录");
        assert!(dir.ends_with("Vada"));
    }
}
