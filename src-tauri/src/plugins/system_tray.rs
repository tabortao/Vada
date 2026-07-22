//! 系统托盘插件（T-3014 / v2.11.7）
//!
//! 职责：
//! 1. 在应用启动时创建系统托盘图标（id = "main-tray"）
//! 2. 提供托盘右键菜单：「显示主窗口」+「退出」
//! 3. 拦截主窗口的 `CloseRequested` 事件，按用户设置决定隐藏到托盘或直接退出
//!
//! 关键设计：
//! - 关闭行为由 `AppState.close_action` 缓存决定（O(1) 读取，无需 await DB）
//! - 用户在设置中切换时，由 `commands::settings::settings_update` 刷新缓存
//! - `resolve_close_action` 是纯函数，独立可单测
//!
//! 参考实现：[`docs/Reference/tauri-app-template/src-tauri/src/plugins/system_tray.rs`](file:///d:/Code/Rust/Vada/docs/Reference/tauri-app-template/src-tauri/src/plugins/system_tray.rs)

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    plugin::{Builder, TauriPlugin},
    AppHandle, Manager, Runtime,
};

/// 托盘图标 ID
pub const TRAY_ID: &str = "main-tray";
/// 托盘菜单项 ID：显示主窗口
pub const MENU_ID_SHOW: &str = "show";
/// 托盘菜单项 ID：退出
pub const MENU_ID_QUIT: &str = "quit";
/// 主窗口 label
pub const MAIN_WINDOW_LABEL: &str = "main";

/// T-3014 / v2.11.7：关闭按钮行为枚举
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CloseAction {
    /// 隐藏到系统托盘
    Tray,
    /// 真正退出应用
    Exit,
}

/// T-3014 / v2.11.7：根据用户设置决定关闭行为（纯函数，独立可测）
///
/// - `"exit"` → `CloseAction::Exit`
/// - `"tray"` / 其他 / 空字符串 → `CloseAction::Tray`（默认值，兜底）
/// - 大小写不敏感（normalize 到小写）
pub fn resolve_close_action(action: &str) -> CloseAction {
    match action.trim().to_lowercase().as_str() {
        "exit" => CloseAction::Exit,
        _ => CloseAction::Tray,
    }
}

/// T-3014 / v2.11.7：显示主窗口（托盘菜单 / 左键 / 子窗口跳转主窗口复用）
///
/// 行为：
/// 1. 找到 label = "main" 的窗口
/// 2. `show()` → `unminimize()` → `set_focus()`
/// 3. 任一调用失败不传播（窗口可能已存在/未创建）
pub fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// T-3014 / v2.11.7：初始化系统托盘插件
///
/// 在 setup 阶段创建托盘图标、菜单、左右键回调。
/// 拦截所有窗口的 CloseRequested 事件，按 `AppState.close_action` 缓存决策。
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("system-tray")
        .setup(|app, _| {
            // 创建托盘菜单（默认中文文案：显示主窗口 / 退出）
            let menu = Menu::with_id_and_items(
                app,
                "system-tray",
                &[
                    &MenuItem::with_id(app, MENU_ID_SHOW, "显示主窗口", true, None::<&str>)?,
                    &PredefinedMenuItem::separator(app)?,
                    &MenuItem::with_id(app, MENU_ID_QUIT, "退出", true, None::<&str>)?,
                ],
            )?;

            // 构建托盘图标
            TrayIconBuilder::with_id(TRAY_ID)
                .menu(&menu)
                .icon(
                    app.default_window_icon()
                        .cloned()
                        .ok_or("无法获取默认窗口图标")?,
                )
                .tooltip("Vada")
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    // 左键单击 = 显示主窗口
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .on_menu_event(|app, event| match event.id.as_ref() {
                    MENU_ID_SHOW => {
                        show_main_window(app);
                    }
                    MENU_ID_QUIT => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .on_window_ready(move |window| {
            // 拦截主窗口的 CloseRequested 事件
            if window.label() != MAIN_WINDOW_LABEL {
                return;
            }

            let window_clone = window.clone();
            window.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    // 读取缓存的 close_action 决策
                    let app_handle = window_clone.app_handle();
                    let action = app_handle
                        .try_state::<crate::AppState>()
                        .map(|state| {
                            state
                                .close_action
                                .read()
                                .ok()
                                .map(|guard| resolve_close_action(guard.as_str()))
                                .unwrap_or(CloseAction::Tray)
                        })
                        .unwrap_or(CloseAction::Tray);

                    match action {
                        CloseAction::Tray => {
                            // 隐藏到托盘，阻止默认关闭
                            let _ = window_clone.hide();
                            api.prevent_close();
                        }
                        CloseAction::Exit => {
                            // 不拦截，应用退出
                        }
                    }
                }
            });
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolve_close_action_tray() {
        assert_eq!(resolve_close_action("tray"), CloseAction::Tray);
    }

    #[test]
    fn resolve_close_action_exit() {
        assert_eq!(resolve_close_action("exit"), CloseAction::Exit);
    }

    #[test]
    fn resolve_close_action_case_insensitive() {
        assert_eq!(resolve_close_action("TRAY"), CloseAction::Tray);
        assert_eq!(resolve_close_action("Exit"), CloseAction::Exit);
        assert_eq!(resolve_close_action("EXIT"), CloseAction::Exit);
    }

    #[test]
    fn resolve_close_action_unknown_defaults_to_tray() {
        // 未知值兜底为 tray（保守：绝不误退）
        assert_eq!(resolve_close_action("foo"), CloseAction::Tray);
        assert_eq!(resolve_close_action("hide"), CloseAction::Tray);
    }

    #[test]
    fn resolve_close_action_empty_defaults_to_tray() {
        assert_eq!(resolve_close_action(""), CloseAction::Tray);
        assert_eq!(resolve_close_action("   "), CloseAction::Tray);
    }

    #[test]
    fn resolve_close_action_with_whitespace() {
        // 前后空白不影响判断
        assert_eq!(resolve_close_action("  tray  "), CloseAction::Tray);
        assert_eq!(resolve_close_action("\texit\n"), CloseAction::Exit);
    }
}
