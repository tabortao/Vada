//! 通用系统工具 IPC 命令
//!
//! 提供与平台系统交互的工具（打开本地文件 / 目录），
//! 绕过 Tauri 2.x `plugin-shell` 的 scope 限制
//! （plugin-shell 默认仅允许 http/https/mailto 等 URL 协议，
//! 本地文件路径会被静默拒绝；改用原生进程命令直接打开）。

use std::path::PathBuf;

use serde::Serialize;

use crate::utils::error::{AppError, CmdResult};

/// 调用系统默认程序打开一个本地文件或目录。
///
/// - Windows：`explorer.exe "<path>"`（v2.30.8 起不再走 `cmd /c start`）
/// - macOS：`open "<path>"`
/// - Linux：`xdg-open "<path>"`
///
/// 对文件：调起系统默认应用（图片查看器 / Word / PDF 等）。
/// 对目录：在文件管理器中打开该目录。
///
/// ## 为什么不再用 `cmd /c start`（v2.30.8）
/// `cmd` 会把参数中的 `&` 当命令分隔符：路径形如 `C:\a & calc.exe`
/// 时第二条命令会被执行（命令注入）。`explorer.exe` 不经 cmd 解析，
/// 且属于 GUI 子系统，不会闪黑框。
///
/// ## 安全说明
/// 该命令接受渲染层传入的任意路径，调用方（前端）必须只传用户已选择/已登记的
/// 文件或目录；后续如需更强约束，应改为白名单校验 + `tauri-plugin-opener`。
#[tauri::command]
pub async fn util_open(path: String) -> CmdResult<()> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(&path)
            .spawn()
            .map_err(AppError::Io)?;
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

/// v2.10.1：CLI 信息（用于设置页「CLI 工具」分类）
///
/// 返回 CLI 二进制的安装路径与状态，便于用户按路径手动加 PATH。
///
/// 字段：
/// - `cli_dir`：CLI 所在目录（绝对路径；用于 `Path` 环境变量）
/// - `cli_path`：CLI 完整路径（绝对路径；可直接双击或 `& "<path>"` 调用）
/// - `exists`：CLI 二进制是否真实存在
/// - `main_path`：主程序路径（用于诊断安装位置）
#[derive(Debug, Serialize)]
pub struct CliInfo {
    pub cli_dir: String,
    pub cli_path: String,
    pub exists: bool,
    pub main_path: String,
}

#[tauri::command]
pub async fn cli_get_info() -> CmdResult<CliInfo> {
    // v2.10.1：CLI 路径由主程序路径推算
    // - 安装后：CLI 在 `${INSTDIR}/cli/vada.exe`
    // - 开发模式：CLI 在 `${target_dir}/vada-cli.exe`（与主程序同目录，无 cli/）
    let main_exe = std::env::current_exe().map_err(|e| AppError::Io(e))?;
    let main_path = main_exe.to_string_lossy().to_string();

    let cli_path: PathBuf = {
        // 优先：main 同级的 `cli/vada.exe`（NSIS 安装结构）
        let candidate = main_exe
            .parent()
            .map(|p| p.join("cli").join("vada.exe"))
            .unwrap_or_else(|| PathBuf::from("cli/vada.exe"));
        if candidate.exists() {
            candidate
        } else {
            // 兜底：main 同级直接 `vada-cli.exe`（cargo build --bin vada-cli 默认位置）
            main_exe
                .parent()
                .map(|p| p.join("vada-cli.exe"))
                .unwrap_or_else(|| PathBuf::from("vada-cli.exe"))
        }
    };

    let cli_dir = cli_path
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    let info = CliInfo {
        cli_dir,
        cli_path: cli_path.to_string_lossy().to_string(),
        exists: cli_path.exists(),
        main_path,
    };
    Ok(info)
}

/// T-3016 / v2.11.9：退出整个 Vada 应用
///
/// - 前端「设置 / 退出登录」菜单触发
/// - 与系统托盘「退出」行为一致（见 `plugins::system_tray`）
/// - 二次确认由前端 `useConfirm()` 处理，此处不再校验
///
/// 参数：
/// - `app`：Tauri 自动注入的 AppHandle（用 `#[tauri::command]` 规范签名）
///
/// 副作用：
/// - 调用 `app.exit(0)` 正常退出整个进程
/// - 写一条 `tracing::info!` 日志，便于排查用户主动退出原因
#[tauri::command]
pub fn app_exit(app: tauri::AppHandle) -> CmdResult<()> {
    tracing::info!("app_exit: 用户主动退出应用（来自导航栏「退出登录」菜单）");
    app.exit(0);
    // 显式 Ok：app.exit(0) 立即终止进程，正常情况下不会执行到这里
    Ok(())
}

/// T-3030 / v2.12.0：重启 Vada 应用
///
/// ## 用途
/// - 前端在「数据恢复成功」或「修改数据目录成功」后调用
/// - Tauri 2.x 内置 `app.restart()` 优雅退出并重新拉起
/// - 所有 DB 连接、文件句柄会在进程退出时由 OS 释放
///   → 前端无需主动关闭 r2d2 / sea-orm 连接池
///
/// ## 行为
/// - 调用 `app.restart()` 立即终止当前进程
/// - 操作系统会重启 Vada 进程（NSIS 安装模式下由 Tauri 注册的启动器触发）
/// - 写 `tracing::info!` 日志，便于排查重启原因
///
/// `app.restart()` 内部调用 `std::process::exit(0)`，理论上不会返回。
/// 用 `#[allow(unreachable_code)]` 抑制编译器警告并显式 `Ok(())` 与其他命令风格一致。
#[tauri::command]
#[allow(unreachable_code)]
pub fn app_restart(app: tauri::AppHandle) -> CmdResult<()> {
    tracing::info!("app_restart: 用户触发自动重启（数据恢复 / 数据目录迁移后）");
    app.restart();
    // app.restart() 内部 std::process::exit(0)，不会执行到这里
    Ok(())
}
