//! 悬浮球（Tauri 子窗口）IPC 命令
//!
//! - `floating_ball_show`：创建 / 前置 悬浮球窗口
//! - `floating_ball_hide`：关闭悬浮球窗口
//!
//! 窗口 label: `floating-ball`
//! 入口页面：前端路由 `/floating-ball`（实际通过 `WebviewUrl::App("floating-ball")` 加载）
//! 状态推送：前端通过 `floating-ball:state` 事件把计时状态从主窗口推到子窗口
//!
//! 窗口尺寸（v2.1.0）：
//! - 球体：64x64，位于窗口右下角（m-2 内边距）
//! - 窗口：240x240，给右键菜单（≥ 120px 宽、~100px 高）留出展开空间
//! - 右键菜单会浮在球体左上方，避免被窗口裁剪

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const BALL_LABEL: &str = "floating-ball";
const BALL_URL_PATH: &str = "floating-ball";

/// 弹出悬浮球窗口的核心逻辑（v2.2.5：提取为公开函数，供 focus_start 直接调用）
///
/// 已存在则 show + set_focus；不存在则创建新窗口。
pub fn show_floating_ball(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(BALL_LABEL) {
        // 已存在：取消最小化 + 显示 + 聚焦
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }

    // v2.1.0：窗口 240x240（容纳 64x64 球体 + 120px 右键菜单 + 边距）
    WebviewWindowBuilder::new(app, BALL_LABEL, WebviewUrl::App(BALL_URL_PATH.into()))
        .title("Vada 悬浮球")
        .inner_size(240.0, 240.0)
        .min_inner_size(120.0, 120.0)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .shadow(false)
        .build()
        .map_err(|e| format!("创建悬浮球失败: {e}"))?;

    Ok(())
}

/// 弹出悬浮球窗口（IPC 命令包装）
#[tauri::command]
pub async fn floating_ball_show(app: AppHandle) -> Result<(), String> {
    show_floating_ball(&app)
}

/// 隐藏悬浮球窗口（v2.2.4：用 hide 代替 close，避免窗口销毁后重建失败）
///
/// 之前用 win.close() 会销毁窗口，下次 floating_ball_show 时需要重新创建，
/// 但 Tauri 内部 label 清理可能不完整导致 WebviewWindowBuilder::new 失败。
/// 改为 win.hide() 只隐藏不销毁，下次 show 即可。
#[tauri::command]
pub async fn floating_ball_hide(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(BALL_LABEL) {
        let _ = win.hide();
    }
    Ok(())
}
