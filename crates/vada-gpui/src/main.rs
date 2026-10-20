//! vada-gpui：GPUI 版 Vada 桌面端入口（阶段 5，全页面）
//!
//! 启动顺序（与 Tauri 壳一致）：
//! 1. `init_core()`：日志 → 数据目录 → DB 迁移 → SeaORM → 设置 bootstrap
//! 2. 读取设置中的主题 → 初始化 GPUI Kit → 中文字体
//! 3. 挂载全局状态 [`VadaApp`] → 打开主窗口（[`AppShell`]）
//!
//! UI 直调 vada-core services（无 IPC），业务异步全部经
//! [`app_state::spawn_db`] 派发到 `VadaRuntime`。

mod app_state;
mod nav;
mod pages;
mod shell;
mod util;

use gpui_kit::component::theme::{Theme, ThemeMode};
use gpui_kit::*;
use vada_core::db::models::settings::Settings;

use app_state::{init_core, VadaApp};
use nav::{ActivePage, NavState};
use shell::AppShell;

/// 读取启动主题（读取失败按浅色）
fn load_settings_theme(state: &app_state::AppState) -> (String, String, String) {
    let settings: Option<Settings> = state.runtime.block_on(async { state.settings.get().await.ok() });
    let theme = settings
        .as_ref()
        .map(|s| s.theme.clone())
        .unwrap_or_else(|| "light".to_string());
    let accent = settings
        .as_ref()
        .map(|s| s.accent_color.clone())
        .unwrap_or_else(|| "#5B5BD6".to_string());
    let route = settings
        .as_ref()
        .map(|s| s.default_route.clone())
        .unwrap_or_else(|| "/".to_string());
    (theme, accent, route)
}

fn main() {
    // 1. 业务核心（失败即致命：数据目录 / 迁移不可用）
    let state = match init_core() {
        Ok(s) => s,
        Err(e) => {
            eprintln!("[vada-gpui] 启动失败: {e}");
            return;
        }
    };
    let (theme_name, accent, route) = load_settings_theme(&state);
    tracing::info!("[vada-gpui] 主题: {theme_name} / 强调色: {accent} / 默认页: {route}");

    let state_for_ui = state.clone();

    // 2. GPUI 应用
    application()
        .with_assets(assets::Assets)
        .run(move |cx| {
            init(cx);

            // 中文字体：Windows DirectWrite 按名解析
            Theme::update(cx, |theme| {
                theme.font_family = "Microsoft YaHei".into();
            });
            // 启动主题：light / dark / system（system 跟随 OS 外观）
            let mode: ThemeMode = match theme_name.as_str() {
                "light" => ThemeMode::Light,
                "dark" => ThemeMode::Dark,
                _ => cx.window_appearance().into(),
            };
            Theme::change(mode, None, cx);
            pages::settings::apply_accent(cx, &accent);

            // 3. 全局业务状态
            cx.set_global(VadaApp(state_for_ui.clone()));

            // 4. 主窗口（1280×860，可缩放）
            let options = WindowOptions {
                window_bounds: Some(WindowBounds::Windowed(Bounds {
                    origin: point(px(80.), px(80.)),
                    size: size(px(1280.), px(860.)),
                })),
                titlebar: Some(TitlebarOptions {
                    title: Some("Vada".into()),
                    ..Default::default()
                }),
                window_min_size: Some(size(px(960.), px(640.))),
                ..Default::default()
            };
            open_window(options, cx, |window, cx| {
                let nav = cx.new(|_| {
                    let mut nav = NavState::default();
                    nav.goto(ActivePage::from_route(&route));
                    nav
                });
                cx.new(|cx| AppShell::new(nav, window, cx))
            })
            .expect("打开主窗口失败");
        });
}
