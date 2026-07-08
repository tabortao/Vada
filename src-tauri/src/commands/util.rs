//! 通用系统工具 IPC 命令
//!
//! 提供与平台系统交互的工具（打开本地文件 / 目录），
//! 绕过 Tauri 2.x `plugin-shell` 的 scope 限制
//! （plugin-shell 默认仅允许 http/https/mailto 等 URL 协议，
//! 本地文件路径会被静默拒绝；改用原生进程命令直接打开）。

use crate::utils::error::{AppError, CmdResult};

/// 调用系统默认程序打开一个本地文件或目录。
///
/// - Windows：`cmd /c start "" "<path>"`
/// - macOS：`open "<path>"`
/// - Linux：`xdg-open "<path>"`
///
/// 对文件：调起系统默认应用（图片查看器 / Word / PDF 等）。
/// 对目录：在文件管理器中打开该目录。
#[tauri::command]
pub async fn util_open(path: String) -> CmdResult<()> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/c", "start", "", &path])
            .spawn()
            .map_err(|e| AppError::Io(e))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| AppError::Io(e))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| AppError::Io(e))?;
    }
    Ok(())
}
