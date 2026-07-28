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

/// T-3090 / v2.25.1：切换主窗口动作（纯函数，独立可单测）
///
/// - `ToggleAction::Hide` → 窗口可见时应隐藏（用户按下 Alt+V 时主窗口在前台）
/// - `ToggleAction::Show` → 窗口不可见时应显示并聚焦（含最小化状态）
///
/// 与用户设置中的 `close_action` 无关：Alt+V 始终是 toggle，不会触发应用退出。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ToggleAction {
    /// 隐藏主窗口（最小化到托盘/任务栏）
    Hide,
    /// 显示主窗口（含 unminimize + set_focus）
    Show,
}

/// T-3090 / v2.25.1：根据窗口当前可见性决定 toggle 动作（纯函数）
///
/// - `is_visible == true` → `ToggleAction::Hide`
/// - `is_visible == false` → `ToggleAction::Show`
///
/// 便于单测覆盖边界，且不依赖 Tauri 窗口句柄。
pub fn decide_toggle_action(is_visible: bool) -> ToggleAction {
    if is_visible {
        ToggleAction::Hide
    } else {
        ToggleAction::Show
    }
}

/// T-3092 / v2.25.1：判断全局快捷键事件是否应执行回调（纯函数）
///
/// **根因**：Tauri `tauri-plugin-global-shortcut` 在键盘**按下（Pressed）和释放（Released）时
/// 都会触发** `on_shortcut` 回调。如果 handler 不区分 state，按一次 Alt+V 实际会被调用两次：
/// - 第一次（Pressed）→ toggle show（窗口从隐藏变为可见）
/// - 第二次（Released）→ toggle hide（窗口立刻又被隐藏）
/// → 用户看到"按下 Alt+V，页面显示后立马又隐藏了"
///
/// **修复**：handler 入口处过滤，仅在 Pressed 时执行实际逻辑。
///
/// - `Pressed` → 返回 `true`（应处理）
/// - `Released` → 返回 `false`（应跳过）
pub fn should_handle_shortkey_event(state: tauri_plugin_global_shortcut::ShortcutState) -> bool {
    use tauri_plugin_global_shortcut::ShortcutState;
    matches!(state, ShortcutState::Pressed)
}

/// T-3090 / v2.25.1：切换主窗口可见性（Alt+V 全局快捷键）
///
/// 用户原话："按下显示主窗口快捷键（ALT+V），显示主窗口，再次按下显示主窗口快捷键
///          （ALT+V），需要可以最小化到托盘，再次按下再显示主窗口。"
///
/// 行为（toggle）：
/// 1. 找到 label = "main" 的窗口
/// 2. `is_visible() == true` → `hide()`（最小化到托盘/任务栏）
/// 3. `is_visible() == false` → `show()` + `unminimize()` + `set_focus()`（显示主窗口）
/// 4. 任一调用失败不传播（窗口可能已存在/未创建）
///
/// 与 `show_main_window` 的差异：
/// - `show_main_window`：无论窗口状态如何都强制 show（适合托盘菜单、托盘左键点击）
/// - `toggle_main_window`：根据当前可见性切换（适合快捷键反复按下）
///
/// 注意：用户设置中的 `close_action`（"tray" / "exit"）不影响此行为。
/// Alt+V 始终是"显示 ↔ 隐藏到托盘"切换，不触发应用退出。
pub fn toggle_main_window<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) else {
        return;
    };
    // 优先用 is_visible() 判断（同时考虑 minimized 状态）
    let visible = window.is_visible().unwrap_or(false);
    match decide_toggle_action(visible) {
        ToggleAction::Hide => {
            // 窗口可见 → 隐藏（不退出，模拟"最小化到托盘"）
            let _ = window.hide();
        }
        ToggleAction::Show => {
            // 窗口不可见（含最小化）→ 显示并聚焦
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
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

    // v2.25.1 / T-3090：decide_toggle_action 纯函数单测
    // 用户原话："按下显示主窗口快捷键（ALT+V），显示主窗口，再次按下显示主窗口快捷键
    //          （ALT+V），需要可以最小化到托盘，再次按下再显示主窗口。"
    #[test]
    fn decide_toggle_action_visible_hides() {
        // 窗口可见 → 应隐藏（最小化到托盘）
        assert_eq!(decide_toggle_action(true), ToggleAction::Hide);
    }

    #[test]
    fn decide_toggle_action_hidden_shows() {
        // 窗口不可见 → 应显示并聚焦
        assert_eq!(decide_toggle_action(false), ToggleAction::Show);
    }

    #[test]
    fn decide_toggle_action_repeated_toggle() {
        // 反复切换：visible → Hide → 隐藏后 visible=false → Show → 可见后 visible=true → Hide ...
        let mut v = true;
        for _ in 0..5 {
            let action = decide_toggle_action(v);
            // 模拟应用动作后，窗口可见性翻转
            v = matches!(action, ToggleAction::Show);
        }
        // 5 次 toggle 后，可见性翻转 5 次：true → false → true → false → true → false
        assert!(!v);
    }

    #[test]
    fn decide_toggle_action_minimized_treated_as_hidden() {
        // 设计说明：Tauri is_visible() 在窗口最小化时返回 false
        // → 用户从最小化状态按 Alt+V 应显示窗口（与 visible=false 行为一致）
        // 这里仅验证纯函数：visible=false → Show
        assert_eq!(decide_toggle_action(false), ToggleAction::Show);
    }

    #[test]
    fn toggle_action_enum_equality() {
        // enum 派生 PartialEq
        assert_eq!(ToggleAction::Hide, ToggleAction::Hide);
        assert_eq!(ToggleAction::Show, ToggleAction::Show);
        assert_ne!(ToggleAction::Hide, ToggleAction::Show);
    }

    // v2.25.1 / T-3092：should_handle_shortkey_event 纯函数单测
    // 根因：Tauri 全局快捷键按下 + 释放都会触发回调，不区分 state 会按一次触发两次
    use tauri_plugin_global_shortcut::ShortcutState;
    use super::should_handle_shortkey_event;

    #[test]
    fn should_handle_shortkey_event_pressed() {
        // 按下时：应处理
        assert!(should_handle_shortkey_event(ShortcutState::Pressed));
    }

    #[test]
    fn should_handle_shortkey_event_released() {
        // 释放时：应跳过（关键修复点）
        assert!(!should_handle_shortkey_event(ShortcutState::Released));
    }

    #[test]
    fn should_handle_shortkey_event_simulation() {
        // 模拟一次 Alt+V 按键周期：press → release
        // 仅 Pressed 应处理，Released 应跳过
        let events = [ShortcutState::Pressed, ShortcutState::Released];
        let handled_count = events
            .iter()
            .filter(|s| should_handle_shortkey_event(**s))
            .count();
        // 关键断言：一次按键周期只触发 1 次（而不是 2 次）
        assert_eq!(handled_count, 1, "一次按键周期应只触发 1 次 handler");
    }
}
