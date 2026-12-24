//! 悬浮球（Tauri 子窗口）IPC 命令
//!
//! - `floating_ball_show`：创建 / 前置 悬浮球窗口
//! - `floating_ball_hide`：关闭悬浮球窗口
//! - `floating_ball_set_menu_open`：前端右键菜单开合时同步「可交互范围」（v2.37.0）
//!
//! 窗口 label: `floating-ball`
//! 入口页面：前端路由 `/floating-ball`（实际通过 `WebviewUrl::App("floating-ball")` 加载）
//! 状态推送：前端通过 `floating-ball:state` 事件把计时状态从主窗口推到子窗口
//!
//! 窗口尺寸（v2.1.0 起）：
//! - 球体：64x64，位于窗口左上角
//! - 窗口：240x240，给右键菜单（≥ 120px 宽、~100px 高）留出展开空间
//!
//! **v2.37.0 点击穿透**：
//! 透明窗口本身会拦截鼠标，导致球体周围的透明区域挡住桌面点击。
//! 这里用后台线程轮询全局鼠标位置：
//! - 菜单未展开：仅左上角 64x64 球体区域可交互，其余区域 `set_ignore_cursor_events(true)`
//! - 菜单展开：整个 240x240 窗口可交互（菜单需要点击）

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const BALL_LABEL: &str = "floating-ball";
const BALL_URL_PATH: &str = "floating-ball";

/// 窗口边长（容纳球体 + 右键菜单）
const WINDOW_SIZE: f64 = 240.0;
/// 球体边长（左上角可交互区域）
const BALL_SIZE: f64 = 64.0;
/// 鼠标轮询间隔（毫秒）——40ms 兼顾跟手与 CPU 占用
const HOVER_POLL_MS: u64 = 40;

/// 右键菜单是否展开（前端通过 IPC 同步）
static MENU_OPEN: AtomicBool = AtomicBool::new(false);
/// 轮询线程是否已启动（避免重复 spawn）
static WATCHER_STARTED: AtomicBool = AtomicBool::new(false);

/// 弹出悬浮球窗口的核心逻辑（v2.2.5：提取为公开函数，供 focus_start 直接调用）
///
/// 已存在则显示（不激活窗口）；不存在则创建新窗口。
pub fn show_floating_ball(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(BALL_LABEL) {
        // 已存在：取消最小化 + 显示（v2.42.0：不抢焦点）
        let _ = win.unminimize();
        let _ = win.show();
        // v2.37.0：重新弹出时菜单必然是关闭状态，避免停在「全窗口可交互」
        MENU_OPEN.store(false, Ordering::Relaxed);
        spawn_interactive_watcher(app.clone());
        return Ok(());
    }

    // v2.1.0：窗口 240x240（容纳 64x64 球体 + 120px 右键菜单 + 边距）
    WebviewWindowBuilder::new(app, BALL_LABEL, WebviewUrl::App(BALL_URL_PATH.into()))
        .title("Vada 悬浮球")
        .inner_size(WINDOW_SIZE, WINDOW_SIZE)
        .min_inner_size(120.0, 120.0)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        // v2.42.0：悬浮球不抢焦点（Windows: WS_EX_NOACTIVATE）
        .focused(false)
        .focusable(false)
        .shadow(false)
        .build()
        .map_err(|e| format!("创建悬浮球失败: {e}"))?;

    MENU_OPEN.store(false, Ordering::Relaxed);
    spawn_interactive_watcher(app.clone());
    Ok(())
}

/// 后台轮询鼠标位置，动态切换窗口的「忽略鼠标事件」状态
///
/// 透明窗口默认整窗拦截点击；这里只在鼠标位于球体（或展开的菜单）上时
/// 让窗口接收事件，其余区域点击穿透到桌面 / 其他应用。
fn spawn_interactive_watcher(app: AppHandle) {
    if WATCHER_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(HOVER_POLL_MS));
        let Some(win) = app.get_webview_window(BALL_LABEL) else {
            // 窗口被销毁 → 结束线程，下次弹出时重新启动
            WATCHER_STARTED.store(false, Ordering::SeqCst);
            break;
        };
        if !win.is_visible().unwrap_or(false) {
            continue;
        }
        let (Ok(cursor), Ok(pos), Ok(size)) = (
            app.cursor_position(),
            win.outer_position(),
            win.outer_size(),
        ) else {
            continue;
        };
        let scale = win.scale_factor().unwrap_or(1.0);
        let left = pos.x as f64;
        let top = pos.y as f64;
        let in_window = cursor.x >= left
            && cursor.y >= top
            && cursor.x < left + size.width as f64
            && cursor.y < top + size.height as f64;
        // 菜单展开 → 整窗可交互；否则只有左上角球体区域可交互
        let interactive = if MENU_OPEN.load(Ordering::Relaxed) {
            in_window
        } else {
            let ball = BALL_SIZE * scale;
            in_window && cursor.x < left + ball && cursor.y < top + ball
        };
        let _ = win.set_ignore_cursor_events(!interactive);
    });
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
    // v2.37.0：隐藏后菜单必然关闭，避免下次弹出时停在「整窗可交互」
    MENU_OPEN.store(false, Ordering::Relaxed);
    if let Some(win) = app.get_webview_window(BALL_LABEL) {
        let _ = win.hide();
    }
    Ok(())
}

/// 同步右键菜单开合状态（v2.37.0）
///
/// 菜单展开时整窗可交互；菜单关闭后恢复「仅球体区域可点击」。
#[tauri::command]
pub fn floating_ball_set_menu_open(open: bool) -> Result<(), String> {
    MENU_OPEN.store(open, Ordering::Relaxed);
    Ok(())
}
