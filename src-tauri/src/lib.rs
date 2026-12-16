//! Vada 应用入口

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

mod ai;
mod api;
mod backup;
mod commands;
mod db;
mod plugins;
mod services;
mod utils;

// v2.10.0：CLI 模块（Tauri Sidecar 二进制专用，主程序不用）
// - 模块在 lib 中 pub 暴露，src/bin/vada.rs 通过 `use vada_lib::cli` 访问
// - 内部不依赖 Tauri（仅 HTTP 客户端调本地 API）
pub mod cli;

use db::DbPool;
use sea_orm::DatabaseConnection;
use services::reminder_service::ReminderService;
use services::settings_service::SettingsService;

pub struct AppState {
    /// 旧 rusqlite 连接池（settings / 渐进式迁移中的表仍在用）
    pub db: Arc<DbPool>,
    /// SeaORM 异步连接（projects 等已迁移模块使用）
    pub sea: Arc<DatabaseConnection>,
    pub settings: Arc<SettingsService>,
    /// v2.5.0：应用数据目录（v2.5.8：全局报告落盘于 ${data_dir}/报告/{周报|月报|年报|临时}/）
    pub data_dir: PathBuf,
    /// v2.9.0：RESTful API 服务（None = 禁用 / 启动失败）
    pub api_server: Arc<tokio::sync::Mutex<Option<crate::api::ApiServer>>>,
    /// v2.9.1：Tauri AppHandle 引用，用于 API 层在写操作后 emit 事件触发前端刷新
    ///
    /// 背景：之前 API 写操作只改 DB 不 emit 事件，导致 API 用户创建/更新/删除任务后
    /// 前端 UI 不刷新。`task:updated` 事件可被 App.tsx 监听并 invalidate TanStack Query。
    /// 必须用 AppHandle 而不是 EventName 字符串以保证事件名常量化和未来可扩展。
    pub app: AppHandle,
    /// T-3014 / v2.11.7：缓存主窗口「关闭」按钮行为（"tray" | "exit"）
    ///
    /// - 在 setup 末尾从 settings 同步读一次初始化（默认 "tray"）
    /// - 用户切换设置时由 [`commands::settings::settings_update`] 回调刷新
    /// - 窗口 `CloseRequested` 事件用此缓存做 O(1) 决策，避免在窗口事件里 await DB
    pub close_action: Arc<std::sync::RwLock<String>>,
    /// v2.26.0 / T-3093-5：活跃的 AI 流式会话取消令牌表
    ///
    /// - key: conversation_id（同一会话同时只允许一个流式；新发起会取消旧流式）
    /// - value: CancellationToken，调用 `ai_chat_cancel` 时取出并 `cancel()`
    /// - 流式任务结束后（无论 Done/Error/Aborted）从表中移除
    /// - 协作式取消：流式循环在每轮开始 + 拉流期间 `cancel.is_cancelled()` 检查
    pub active_ai_cancels: Arc<tokio::sync::Mutex<HashMap<String, tokio_util::sync::CancellationToken>>>,
    /// v2.35.1：本机 Web 服务句柄（设置页可切换「仅本机 / 局域网」并即时重启）
    pub web_server: Arc<tokio::sync::Mutex<Option<crate::api::web::WebServer>>>,
    /// v2.33.1：Web SSE 事件广播（重启 Web 服务时复用，避免丢订阅源）
    pub web_events: tokio::sync::broadcast::Sender<String>,
}

/// 解析快捷键字符串为 `Shortcut`（v2.7.0 / T-1100）
///
/// 支持格式（大小写不敏感）：
/// - `"Alt+F"`、`"Ctrl+Shift+A"`、`"CommandOrControl+Alt+Q"`
/// - 修饰键：`Alt` / `Shift` / `Control` / `Super` / `Meta` / `Cmd`（=Super）
/// - 组合键：`+` 连接；空修饰键表示无修饰键
/// - 主键：
///   - `A`-`Z` → `Code::KeyA`..`Code::KeyZ`
///   - `F1`-`F12` → `Code::F1`..`Code::F12`
///   - `0`-`9` → `Code::Digit0`..`Code::Digit9`
///   - `Space` / `Enter` / `Escape` / `Tab` / `Backspace` / `Delete`
///
/// 解析失败时返回 `None`（调用方应回退到默认 `Alt+F`）。
pub fn parse_hotkey_string(s: &str) -> Option<Shortcut> {
    let s = s.trim();
    if s.is_empty() {
        return None;
    }
    let mut mods: Modifiers = Modifiers::empty();
    let mut main_key: Option<&str> = None;
    for token in s.split('+') {
        let token = token.trim();
        if token.is_empty() {
            continue;
        }
        match token.to_lowercase().as_str() {
            "alt" | "option" => mods |= Modifiers::ALT,
            "shift" => mods |= Modifiers::SHIFT,
            "ctrl" | "control" => mods |= Modifiers::CONTROL,
            "super" | "meta" | "cmd" | "command" | "commandorcontrol" => mods |= Modifiers::SUPER,
            _ => {
                if main_key.is_some() {
                    return None; // 多个主键不合法
                }
                main_key = Some(token);
            }
        }
    }
    let code = main_key.and_then(parse_key_code)?;
    Some(Shortcut::new(Some(mods), code))
}

/// 解析主键为 `Code`（仅支持 v2.7.0 计划内的子集）
fn parse_key_code(s: &str) -> Option<Code> {
    // 字母 A-Z
    if s.len() == 1 {
        let c = s.chars().next()?.to_ascii_uppercase();
        if c.is_ascii_alphabetic() {
            return match c {
                'A' => Some(Code::KeyA),
                'B' => Some(Code::KeyB),
                'C' => Some(Code::KeyC),
                'D' => Some(Code::KeyD),
                'E' => Some(Code::KeyE),
                'F' => Some(Code::KeyF),
                'G' => Some(Code::KeyG),
                'H' => Some(Code::KeyH),
                'I' => Some(Code::KeyI),
                'J' => Some(Code::KeyJ),
                'K' => Some(Code::KeyK),
                'L' => Some(Code::KeyL),
                'M' => Some(Code::KeyM),
                'N' => Some(Code::KeyN),
                'O' => Some(Code::KeyO),
                'P' => Some(Code::KeyP),
                'Q' => Some(Code::KeyQ),
                'R' => Some(Code::KeyR),
                'S' => Some(Code::KeyS),
                'T' => Some(Code::KeyT),
                'U' => Some(Code::KeyU),
                'V' => Some(Code::KeyV),
                'W' => Some(Code::KeyW),
                'X' => Some(Code::KeyX),
                'Y' => Some(Code::KeyY),
                'Z' => Some(Code::KeyZ),
                _ => None,
            };
        }
        // 数字 0-9
        if c.is_ascii_digit() {
            return match c {
                '0' => Some(Code::Digit0),
                '1' => Some(Code::Digit1),
                '2' => Some(Code::Digit2),
                '3' => Some(Code::Digit3),
                '4' => Some(Code::Digit4),
                '5' => Some(Code::Digit5),
                '6' => Some(Code::Digit6),
                '7' => Some(Code::Digit7),
                '8' => Some(Code::Digit8),
                '9' => Some(Code::Digit9),
                _ => None,
            };
        }
    }
    // F1-F12
    if let Some(num_str) = s.strip_prefix(['F', 'f']) {
        if let Ok(n) = num_str.parse::<u8>() {
            return match n {
                1 => Some(Code::F1),
                2 => Some(Code::F2),
                3 => Some(Code::F3),
                4 => Some(Code::F4),
                5 => Some(Code::F5),
                6 => Some(Code::F6),
                7 => Some(Code::F7),
                8 => Some(Code::F8),
                9 => Some(Code::F9),
                10 => Some(Code::F10),
                11 => Some(Code::F11),
                12 => Some(Code::F12),
                _ => None,
            };
        }
    }
    // 命名键
    match s.to_lowercase().as_str() {
        "space" => Some(Code::Space),
        "enter" | "return" => Some(Code::Enter),
        "escape" | "esc" => Some(Code::Escape),
        "tab" => Some(Code::Tab),
        "backspace" => Some(Code::Backspace),
        "delete" | "del" => Some(Code::Delete),
        _ => None,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // 日志初始化：文件日志需要数据目录，改到 setup 内解析出 data_dir 之后调用
    // （见 utils::logger::init 的「调用约定」）

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_shell::init())
        // T-3018 / v2.11.11：单实例插件（必须在所有其他插件之前注册）
        // - 行为：用户再次启动 Vada.exe 时，新进程立即退出
        //   → 旧进程收到回调 → 唤起 main 窗口 + 发 "single-instance" 事件给前端
        // - 前端监听事件后跳到 /projects（"直接打开项目页面"）
        // - 必须最先注册：插件内会拦截 argv，多个插件可能争抢
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            use tauri::Manager;
            if let Some(window) = app.get_webview_window("main") {
                // 1. 还原（若已最小化）→ 2. 显示 → 3. 抢焦点
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
            // 4. 通知前端跳到 /projects
            let _ = app.emit("single-instance-navigate", "/projects");
            tracing::info!("[single-instance] 唤起主窗口 + 通知前端跳到 /projects");
        }))
        // T-3014 / v2.11.7：系统托盘插件（自定义关闭行为 + 托盘菜单）
        // - 注册在 setup 阶段之前，确保 setup 内可访问 `app.tray_by_id("main-tray")`
        // - close_action 由 `AppState.close_action` 缓存驱动，O(1) 决策
        .plugin(plugins::system_tray::init())
        // v2.7.0 / T-1100：全局快捷键插件（捕获 Alt+F 等系统级组合键）
        // v2.25.0：移除 Builder.with_handler（之前是全局 handler，会被 show_window_hotkey 误触发
        //   导致 Alt+V 同时弹 quick-add 窗口）。现在每个快捷键用各自的 on_shortcut 绑定专属 handler。
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        // v2.7.0 / T-1100：剪切板读取插件（窗口打开时自动读取剪贴板内容）
        .plugin(tauri_plugin_clipboard_manager::init())
        // v2.24.0：开机启动插件（用户在「设置-通用」切换 autostart_enabled 时调 enable/disable；
        //           setup 阶段也按 settings.autostart_enabled 做一次兜底同步）
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            // =================================================================
            // T-3026 / v2.11.12：setup 阶段只保留首屏强依赖的同步初始化
            // - 必须同步：data_dir / DB 连接池 / 迁移 / SeaORM / settings bootstrap
            // - 后台 spawn：SOUL bootstrap / 技能 bootstrap / close_action 缓存刷新
            //   / API 配置读取与启动 / reminder 轮询 / 全局快捷键注册
            // - 效果：setup() 快速返回（约 100-300 ms 级别）→ 窗口能尽快就绪
            //   → 前端 React mount 调 getCurrentWindow().show() 几乎无感
            // =================================================================

            // 1. 解析数据目录
            let data_dir = utils::paths::resolve_data_dir(app.handle())?;
            std::fs::create_dir_all(&data_dir).ok();

            // 1.2 日志初始化（控制台 + <data_dir>/logs/vada.log 按天滚动）
            // 必须在解析出数据目录之后调用（logger::init 的调用约定）
            utils::logger::init(&data_dir.join("logs"));

            // 1.5 T-3032 / v2.12.2：检查待恢复标记，在 init_pool 之前完成文件替换
            //   - 此时 SQLite 还未打开，没有文件锁，可以安全替换 vada.db
            //   - 解决「恢复失败：另一个程序正在使用此文件」(os error 32) 问题
            if let Err(e) = backup::restore::apply_pending_restore(&data_dir) {
                tracing::error!(
                    "apply_pending_restore 失败：{}（请手动处理 .restore_pending + .restore_tmp_xxx）",
                    e
                );
            }

            let db_path = data_dir.join("vada.db");

            // 2. 初始化 rusqlite 连接池（settings / 旧 service 强依赖）
            let pool = db::init_pool(&db_path).expect("数据库初始化失败");
            db::migrations::run(&pool, &data_dir).expect("数据库迁移失败");

            // 3. 初始化 SeaORM 异步连接
            let sea = tauri::async_runtime::block_on(async {
                db::init_sea(&db_path).await.expect("SeaORM 初始化失败")
            });
            let sea_poll = sea.clone(); // 克隆一份给后台轮询使用

            // 4. 初始化设置（首屏 settings.get() 强依赖）
            let settings_service = Arc::new(SettingsService::new(Arc::new(sea.clone()), data_dir.clone()));
            tauri::async_runtime::block_on(async {
                settings_service.bootstrap().await.expect("设置初始化失败");
            });

            // 5. 注入 AppState（close_action 默认 "tray"，后台异步刷新一次）
            let (web_events, _) = tokio::sync::broadcast::channel::<String>(64);
            app.manage(AppState {
                db: pool.clone(),
                sea: Arc::new(sea),
                settings: settings_service.clone(),
                data_dir: data_dir.clone(),
                api_server: Arc::new(tokio::sync::Mutex::new(None)),
                app: app.handle().clone(),
                close_action: Arc::new(std::sync::RwLock::new("tray".to_string())),
                active_ai_cancels: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
                web_server: Arc::new(tokio::sync::Mutex::new(None)),
                web_events,
            });

            // v2.28.6：提醒/稍后提醒弹窗的待取数据 + 窗口创建锁
            app.manage(commands::reminder::PopupPayloads::default());

            // v2.31.0 / T-3125：作息提醒弹窗的待取数据 + 窗口创建锁
            app.manage(commands::work_reminder::WorkReminderPayloads::default());

            // v2.32.0 / T-3126：喝水 / 站立提醒弹窗的待取数据 + 窗口创建锁
            app.manage(commands::water_reminder::WaterReminderPayloads::default());

            tracing::info!("Vada 核心就绪 - 数据目录: {}", data_dir.display());

            // =================================================================
            // 6. 后台异步初始化（不影响首屏显示）
            //    全部用 tauri::async_runtime::spawn 派发到 Tokio 运行时
            //    任一任务失败仅 tracing::warn，不阻塞主流程
            // =================================================================
            let app_handle = app.handle().clone();
            let data_dir_for_bg = data_dir.clone();
            tauri::async_runtime::spawn(async move {
                // 6.1 SOUL 三件套 bootstrap（v2.11.0）
                use services::ai_soul_service::AiSoulService;
                let soul_svc = AiSoulService::new(&data_dir_for_bg);
                if let Err(e) = soul_svc.bootstrap().await {
                    tracing::warn!("AI 灵魂 bootstrap 失败: {e}");
                }

                // 6.2 技能 bootstrap（v2.11.0 T-3004）
                use services::ai_skill_service::AiSkillService;
                let skill_svc = AiSkillService::new(&data_dir_for_bg);
                if let Err(e) = skill_svc.bootstrap().await {
                    tracing::warn!("AI 技能 bootstrap 失败: {e}");
                }

                // 6.3 异步刷新 close_action 缓存（默认已是 "tray"，这里用真实设置覆盖）
                let state = app_handle.state::<AppState>();
                if let Ok(s) = state.settings.get().await {
                    if let Ok(mut guard) = state.close_action.write() {
                        *guard = s.close_action;
                    }
                }

                // 6.4 后台任务提醒轮询（每 30 秒检查一次到期提醒）
                let app_handle_for_reminder = app_handle.clone();
                tauri::async_runtime::spawn(async move {
                    let mut interval = tokio::time::interval(std::time::Duration::from_secs(30));
                    // 跳过首次立即触发（给应用启动留缓冲）
                    interval.tick().await;
                    loop {
                        interval.tick().await;
                        let service = ReminderService::new(Arc::new(sea_poll.clone()));
                        match service.check_due().await {
                            Ok(due) => {
                                for d in due {
                                    tracing::info!("任务提醒到期: {} - {}", d.task_id, d.task_title);
                                    // v2.28.6：后台直接创建弹窗，不再依赖主窗口 webview
                                    // 的 `reminder:due` 监听（事件丢失会导致提醒彻底不弹）。
                                    // show_reminder_popup 内部串行化窗口创建并复用窗口。
                                    if let Err(e) = commands::reminder::show_reminder_popup(
                                        &app_handle_for_reminder,
                                        d,
                                    )
                                    .await
                                    {
                                        tracing::error!("展示到期提醒失败: {e}");
                                    }
                                }
                            }
                            Err(e) => {
                                tracing::error!("check_due 轮询失败: {e}");
                            }
                        }
                    }
                });

                // 6.9 v2.31.0 / T-3125：作息提醒轮询（每 60 秒检查一次）
                // - 仅周一至周五；上班 / 下班时间后 30 分钟内触发，同一天同一时段只弹一次
                // - 触发前先写 work_reminder_last_fired（防重启后重复弹）
                // - 统计从 DashboardService 复用，保证与工作台首页数字一致
                let app_handle_for_work = app_handle.clone();
                tauri::async_runtime::spawn(async move {
                    let mut interval = tokio::time::interval(std::time::Duration::from_secs(60));
                    // 跳过首次立即触发（给应用启动留缓冲）
                    interval.tick().await;
                    loop {
                        interval.tick().await;
                        let st = app_handle_for_work.state::<AppState>();
                        let Ok(s) = st.settings.get().await else {
                            continue;
                        };
                        if !s.work_reminder_enabled {
                            continue;
                        }
                        let now = chrono::Local::now();
                        let Some(kind) = services::work_reminder_service::should_fire(
                            now,
                            &s.work_start_time,
                            &s.work_lunch_time,
                            &s.work_afternoon_time,
                            &s.work_end_time,
                            s.work_reminder_last_fired.as_deref(),
                        ) else {
                            continue;
                        };

                        // 1) 先写去重标记（失败仅 warn，不阻断本次提醒）
                        let mut next = s.clone();
                        next.work_reminder_last_fired =
                            Some(services::work_reminder_service::fired_mark(
                                now.date_naive(),
                                kind,
                            ));
                        if let Err(e) = st.settings.update(next).await {
                            tracing::warn!("作息提醒：写入触发标记失败: {e}");
                        }

                        // 2) 汇总今日统计 → 弹窗
                        let stats =
                            services::work_reminder_service::collect_stats(st.sea.clone()).await;
                        let payload = services::work_reminder_service::WorkReminderPayload {
                            kind: kind.as_str().to_string(),
                            fired_at: crate::utils::id::now_iso(),
                            stats,
                            auto_close_seconds: s.work_reminder_auto_close_seconds.clamp(3, 60),
                        };
                        if let Err(e) = commands::work_reminder::show_work_reminder(
                            &app_handle_for_work,
                            payload,
                        )
                        .await
                        {
                            tracing::error!("展示作息提醒失败: {e}");
                        }
                    }
                });

                // 6.10 v2.32.0 / T-3126：喝水 / 站立提醒轮询（每 60 秒检查一次）
                // - 先站立（锚定今日最新一杯水 + 延迟），后喝水（间隔 + 与作息提醒错峰）
                // - 仅工作日、作息时段内、午休外触发
                // - 触发前先写去重标记（water_reminder_last_fired / water_stand_for_log_id）
                let app_handle_for_water = app_handle.clone();
                tauri::async_runtime::spawn(async move {
                    let mut interval = tokio::time::interval(std::time::Duration::from_secs(60));
                    // 跳过首次立即触发（给应用启动留缓冲）
                    interval.tick().await;
                    loop {
                        interval.tick().await;
                        let st = app_handle_for_water.state::<AppState>();
                        let Ok(s) = st.settings.get().await else {
                            continue;
                        };
                        if !s.water_reminder_enabled {
                            continue;
                        }
                        let Some(cfg) = services::water_reminder_service::build_config(&s) else {
                            continue;
                        };
                        let now = chrono::Local::now();

                        // 1) 站立提醒（优先于喝水提醒）
                        if s.water_stand_reminder_enabled {
                            let latest = services::water_reminder_service::latest_today_log(
                                st.sea.as_ref(),
                            )
                            .await
                            .ok()
                            .flatten();
                            if services::water_reminder_service::should_stand(
                                now,
                                &cfg,
                                true,
                                latest.as_ref(),
                                s.water_stand_for_log_id.as_deref(),
                            ) {
                                let Some(log) = latest else { continue };
                                let mut next = s.clone();
                                next.water_stand_for_log_id = Some(log.id.clone());
                                if let Err(e) = st.settings.update(next).await {
                                    tracing::warn!("站立提醒：写入去重标记失败: {e}");
                                }
                                let summary =
                                    services::water_reminder_service::summary_today(st.sea.as_ref())
                                        .await
                                        .unwrap_or_default();
                                let payload =
                                    crate::db::models::water_log::WaterReminderPayload {
                                        kind: "stand".to_string(),
                                        fired_at: crate::utils::id::now_iso(),
                                        amount_ml: log.amount_ml,
                                        today_total_ml: summary.total_ml,
                                        today_cups: summary.cups,
                                        stand_delay_minutes: s.water_stand_delay_minutes,
                                        auto_close_seconds: s
                                            .water_stand_auto_close_seconds
                                            .clamp(3, 60),
                                    };
                                if let Err(e) = commands::water_reminder::show_water_reminder(
                                    &app_handle_for_water,
                                    payload,
                                )
                                .await
                                {
                                    tracing::error!("展示站立提醒失败: {e}");
                                }
                                continue;
                            }
                        }

                        // 2) 喝水提醒
                        if services::water_reminder_service::should_fire(
                            now,
                            &cfg,
                            s.water_reminder_last_fired.as_deref(),
                        ) {
                            let mut next = s.clone();
                            next.water_reminder_last_fired =
                                Some(crate::utils::id::now_iso());
                            if let Err(e) = st.settings.update(next).await {
                                tracing::warn!("喝水提醒：写入触发标记失败: {e}");
                            }
                            let summary =
                                services::water_reminder_service::summary_today(st.sea.as_ref())
                                    .await
                                    .unwrap_or_default();
                            let payload = crate::db::models::water_log::WaterReminderPayload {
                                kind: "drink".to_string(),
                                fired_at: crate::utils::id::now_iso(),
                                amount_ml: s.water_cup_ml,
                                today_total_ml: summary.total_ml,
                                today_cups: summary.cups,
                                stand_delay_minutes: s.water_stand_delay_minutes,
                                auto_close_seconds: s
                                    .water_reminder_auto_close_seconds
                                    .clamp(3, 60),
                            };
                            if let Err(e) = commands::water_reminder::show_water_reminder(
                                &app_handle_for_water,
                                payload,
                            )
                            .await
                            {
                                tracing::error!("展示喝水提醒失败: {e}");
                            }
                        }
                    }
                });

                // 6.5 全局快捷键注册（quick_add_hotkey / 默认 Alt+F，v2.25.0 拆出专属 handler）
                // - v2.25.0 之前：逻辑放在 Builder.with_handler 全局 handler 里，
                //   但全局 handler 会被 show_window_hotkey（Alt+V）误触发，
                //   导致按下 Alt+V 同时弹 quick-add 窗口（用户报告的 bug 1）
                // - v2.25.0 修复：移除全局 handler，每个快捷键用 on_shortcut 绑定专属逻辑
                let app_handle_for_shortcut = app_handle.clone();
                let shortcut_str = state.settings.get().await.ok().and_then(|s| s.quick_add_hotkey);
                if let Some(s) = shortcut_str.as_deref() {
                    let parsed = parse_hotkey_string(s).or_else(|| {
                        tracing::error!("global_shortcut: 解析快捷键失败: {s}，回退到默认 Alt+F");
                        parse_hotkey_string("Alt+F")
                    });
                    if let Some(shortcut) = parsed {
                        // 闭包类型是 Fn（可多次调用），不能 move 捕获 → 包成 Arc
                        // 每次调用 .clone() 出一个新 handle 给 spawn 的异步任务
                        let app_handle_for_quick_add =
                            std::sync::Arc::new(app_handle_for_shortcut.clone());
                        if let Err(e) = app_handle_for_shortcut.global_shortcut().on_shortcut(
                            shortcut,
                            move |_app, _shortcut, event| {
                                // v2.25.1 / T-3092：Tauri 全局快捷键按下 + 释放都会触发，
                                // 仅在 Pressed 时执行，避免一次按键触发两次 quick-add 弹窗
                                if !plugins::system_tray::should_handle_shortkey_event(event.state) {
                                    return;
                                }
                                let app_handle = app_handle_for_quick_add.clone();
                                tauri::async_runtime::spawn(async move {
                                    use tauri::Manager;
                                    let state = app_handle.state::<AppState>();
                                    // 检查用户是否禁用了快捷键（与启动时一致；这里兜底）
                                    if let Ok(s) = state.settings.get().await {
                                        if s.quick_add_hotkey.is_none() {
                                            return; // 用户禁用
                                        }
                                    }
                                    // v2.17.0 / 阶段 35：先抓取桌面选中文本（Pull 模式）
                                    // 必须在 quick_add_show_sync 之前调用，避免窗口显示抢焦点
                                    // 导致原应用失焦、Ctrl+C 无法复制原选中内容
                                    let selection = tokio::task::spawn_blocking(|| {
                                        utils::selection::capture_selection()
                                    })
                                    .await
                                    .ok()
                                    .flatten();
                                    if let Some(ref text) = selection {
                                        tracing::debug!(
                                            text_len = text.len(),
                                            "global_shortcut: 抓取到桌面选中文本"
                                        );
                                    }

                                    // 显示快捷录入窗口
                                    if let Err(e) =
                                        commands::quick_add::quick_add_show_sync(&app_handle).await
                                    {
                                        tracing::error!(
                                            "global_shortcut: quick_add_show 失败: {e}"
                                        );
                                        return;
                                    }

                                    // v2.17.0：若有选中文本，等待前端 webview ready 后 emit 给前端
                                    // 与 quick_add_show 内部 show 延迟 300ms 对齐 + 50ms 余量
                                    if let Some(text) = selection {
                                        tokio::time::sleep(std::time::Duration::from_millis(
                                            350,
                                        ))
                                        .await;
                                        if let Err(e) =
                                            app_handle.emit("quick-add:selection", &text)
                                        {
                                            tracing::warn!(
                                                "global_shortcut: emit quick-add:selection 失败: {e}"
                                            );
                                        }
                                    }
                                });
                            },
                        ) {
                            tracing::error!("global_shortcut: 注册失败: {e}");
                        } else {
                            tracing::info!("global_shortcut: 已注册 {s}");
                        }
                    }
                } else {
                    tracing::info!("global_shortcut: 用户禁用快捷键");
                }

                // 6.7 v2.24.0：开机启动启动同步（按 settings.autostart_enabled 调 OS 注册表）
                // - 失败仅 warn（fail-soft），不影响主流程
                // - 前端 plugin-autostart 调 enable/disable 时也同步写 settings，
                //   这里的同步主要用于"用户从外部改了设置"后的兜底
                use tauri_plugin_autostart::ManagerExt;
                let autolaunch = app_handle.autolaunch();
                let autostart_target = state
                    .settings
                    .get()
                    .await
                    .ok()
                    .map(|s| s.autostart_enabled)
                    .unwrap_or(false);
                let autostart_res = if autostart_target {
                    autolaunch.enable()
                } else {
                    autolaunch.disable()
                };
                if let Err(e) = autostart_res {
                    tracing::warn!("autostart 启动同步失败（fail-soft）: {e}");
                } else {
                    tracing::info!("autostart 启动同步完成: enabled={autostart_target}");
                }

                // 6.8 v2.24.0：显示主窗口全局快捷键（默认 Alt+V，独立 handler）
                // - 与 quick_add_hotkey 区分：前者弹 quick-add 子窗口；本快捷键 show + focus 主窗口
                // - v2.25.1 / T-3090：改用 toggle_main_window，每次按 Alt+V 切换可见性
                //   - 主窗口可见 → 隐藏到托盘（不退出，符合用户"再次按下最小化到托盘"需求）
                //   - 主窗口隐藏 → show + unminimize + set_focus
                // - 注意：与 close_action（"tray"/"exit"）无关，Alt+V 始终是 toggle
                // - v2.25.1 / T-3092：⚠️ 必须过滤 ShortcutState::Pressed，否则按一次 Alt+V
                //   会被触发两次（按下 + 释放），导致 toggle show → toggle hide，窗口"闪一下"
                let show_window_str = state
                    .settings
                    .get()
                    .await
                    .ok()
                    .and_then(|s| s.show_window_hotkey);
                if let Some(s) = show_window_str.as_deref() {
                    let parsed = parse_hotkey_string(s).or_else(|| {
                        tracing::error!("show_window_hotkey: 解析失败: {s}，回退到默认 Alt+V");
                        parse_hotkey_string("Alt+V")
                    });
                    if let Some(shortcut) = parsed {
                        // 闭包内要 move 持有 app_handle,与外层 on_shortcut 借用冲突 → 单独 clone
                        let app_handle_for_closure = app_handle.clone();
                        if let Err(e) = app_handle.global_shortcut().on_shortcut(
                            shortcut,
                            move |_app, _shortcut, event| {
                                // v2.25.1 / T-3092：Tauri 全局快捷键按下 + 释放都会触发，
                                // 仅在 Pressed 时执行，避免一次按键触发两次 toggle
                                if !plugins::system_tray::should_handle_shortkey_event(event.state) {
                                    return;
                                }
                                // v2.25.1 / T-3090：toggle 行为而非强制 show
                                plugins::system_tray::toggle_main_window(&app_handle_for_closure);
                            },
                        ) {
                            tracing::error!("show_window_hotkey: 注册失败: {e}");
                        } else {
                            tracing::info!("show_window_hotkey: 已注册 {s}（toggle 模式，仅响应 Pressed）");
                        }
                    }
                } else {
                    tracing::info!("show_window_hotkey: 用户禁用");
                }

                // 6.6 v2.33.1：本机 Web 端（独立端口 1422）
                // - 无论 settings.api.enabled 如何都启动
                // - v2.35.1：按 settings.web.lan_enabled 决定监听 127.0.0.1 或 0.0.0.0
                // - 桌面端与 Web 写入通过 broadcast 转发给 SSE 订阅者
                // - 端口被占用时 tracing::error! 明确报错，不静默换端口
                let web_events_tx = state.web_events.clone();
                {
                    use tauri::Listener;
                    let tx = web_events_tx.clone();
                    let _ = app_handle.listen("task:updated", move |_event| {
                        let _ = tx.send("task:updated".to_string());
                    });
                }
                let web_cfg = state
                    .settings
                    .get()
                    .await
                    .ok()
                    .map(|s| s.web.clone())
                    .unwrap_or_default();
                let web_state = crate::api::ApiState::from_app_state(
                    state.db.clone(),
                    state.sea.clone(),
                    state.settings.clone(),
                    state.data_dir.clone(),
                    state.app.clone(),
                );
                match crate::api::web::WebServer::start(
                    web_state,
                    web_events_tx,
                    web_cfg.lan_enabled,
                )
                .await
                {
                    Ok(server) => {
                        *state.web_server.lock().await = Some(server);
                    }
                    Err(e) => tracing::error!("Vada Web 端启动失败: {e}"),
                }

                // 6.7 RESTful API 服务启动决策（按 settings.api.enabled）
                // 启动失败必须 fail-soft（warn），不影响主应用
                let s = state.settings.get().await.ok();
                let api_cfg = s.as_ref().map(|s| s.api.clone()).unwrap_or_default();
                // T-3033 / v2.13.0：同时读取 mcp 配置，写入 ApiState.mcp_config
                let mcp_cfg = s.as_ref().map(|s| s.mcp.clone()).unwrap_or_default();
                if api_cfg.enabled {
                    let mut api_state = crate::api::ApiState::from_app_state(
                        state.db.clone(),
                        state.sea.clone(),
                        state.settings.clone(),
                        state.data_dir.clone(),
                        state.app.clone(),
                    );
                    // 同步写入 mcp 配置
                    api_state.mcp_config = std::sync::Arc::new(mcp_cfg);
                    match crate::api::ApiServer::start(api_state, api_cfg).await {
                        Ok(server) => {
                            let mut guard = state.api_server.lock().await;
                            *guard = Some(server);
                            tracing::info!("RESTful API 已启动");
                        }
                        Err(e) => {
                            tracing::warn!("RESTful API 启动失败（fail-soft）: {e}");
                        }
                    }
                } else {
                    tracing::info!("RESTful API 未启用（用户在设置中可启用）");
                }

                tracing::info!("Vada 后台初始化完成");
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::project::project_list,
            commands::project::project_get,
            commands::project::project_create,
            commands::project::project_update,
            commands::project::project_archive,
            commands::project::project_unarchive,
            commands::project::project_delete,
            commands::project::project_progress,
            // v2.25.0：项目拖拽排序（批量重排 sort_order）
            commands::project::project_reorder,
            commands::task::task_list,
            commands::task::task_get,
            commands::task::task_create,
            commands::task::task_update,
            commands::task::task_complete,
            commands::task::task_reopen,
            commands::task::task_set_status,
            commands::task::task_delete,
            commands::task::task_move,
            // v2.16.0 T-3064：侧边栏 5 视图任务数量
            commands::task::task_count_by_view,
            // v2.18.0：任务软删除 / 恢复 / 永久删除 / 清空垃圾桶
            commands::task::task_purge,
            commands::task::task_restore,
            commands::task::task_purge_all,
            // v2.20.0：任务拖拽排序（批量重排 sort_order）
            commands::task::task_reorder,
            // v2.30.0：任务评论（列表 + 新建 + 删除）
            commands::task_comment::task_comment_list,
            commands::task_comment::task_comment_create,
            commands::task_comment::task_comment_delete,
            commands::task_progress::task_progress_log_list,
            commands::task_progress::task_progress_log_create,
            commands::task_progress::task_progress_log_update,
            commands::task_progress::task_progress_log_delete,
            commands::tag::tag_list,
            commands::tag::tag_create,
            commands::tag::tag_update,
            commands::tag::tag_delete,
            commands::tag::tag_reorder,
            commands::tag::tag_set_pinned,
            commands::focus::focus_start,
            commands::focus::focus_stop,
            commands::focus::focus_pause,
            commands::focus::focus_resume,
            commands::focus::focus_list,
            commands::focus::focus_stats,
            commands::energy::energy_create,
            commands::energy::energy_delete,
            commands::energy::energy_list,
            commands::energy::energy_stats,
            commands::attachment::attachment_upload,
            commands::attachment::attachment_upload_bytes,
            commands::attachment::attachment_list,
            commands::attachment::attachment_delete,
            commands::attachment::attachment_open,
            commands::attachment::attachment_rename,
            commands::attachment::attachment_open_location,
            commands::floating_ball::floating_ball_show,
            commands::floating_ball::floating_ball_hide,
            commands::floating_ball::floating_ball_set_menu_open,
            commands::payment::payment_create,
            commands::payment::payment_update,
            commands::payment::payment_mark_received,
            commands::payment::payment_delete,
            commands::payment::payment_list,
            commands::payment::payment_summary,
            commands::payment::payment_overdue,
            commands::review::review_upsert,
            commands::review::review_create,
            commands::review::review_get,
            commands::review::review_get_by_period,
            commands::review::review_list,
            commands::review::review_update,
            commands::review::review_delete,
            commands::review::review_aggregate,
            commands::project_note::project_note_list,
            commands::project_note::project_note_get,
            commands::project_note::project_note_create,
            commands::project_note::project_note_update,
            commands::project_note::project_note_delete,
            // v2.29.0：项目文档（层级页面 + 版本 + 任务关联）
            commands::project_doc::project_doc_list,
            commands::project_doc::project_doc_get,
            commands::project_doc::project_doc_create,
            commands::project_doc::project_doc_update,
            commands::project_doc::project_doc_delete,
            commands::project_doc::project_doc_reorder,
            commands::project_doc::project_doc_version_list,
            commands::project_doc::project_doc_version_get,
            commands::project_doc::project_doc_version_restore,
            commands::project_doc::project_doc_link_task,
            commands::project_doc::project_doc_unlink_task,
            commands::project_doc::project_doc_tasks,
            commands::project_doc::task_doc_links,
            commands::project_review::project_review_list,
            commands::project_review::project_review_get,
            commands::project_review::project_review_create,
            commands::project_review::project_review_update,
            commands::project_review::project_review_delete,
            commands::report::report_create,
            commands::report::report_get,
            commands::report::report_list,
            commands::report::report_update,
            commands::report::report_delete,
            commands::report::report_render,
            commands::report::report_mark_polished,
            commands::report::report_stats,
            commands::report::report_placeholders_list,
            commands::report::report_aggregate,
            commands::report::report_ai_generate,
            commands::report::report_get_content,
            commands::report::report_update_content,
            commands::settings::settings_get,
            commands::settings::settings_update,
            commands::settings::settings_open_data_dir,
            // T-3030 / v2.12.0：数据目录迁移（自动重启）
            commands::settings::data_dir_change,
            // v2.8.0：用户头像管理
            commands::settings::avatar_upload,
            commands::settings::avatar_clear,
            // v2.9.0：RESTful API Token 管理
            commands::settings::api_token_create,
            commands::settings::api_token_toggle,
            commands::settings::api_token_delete,
            commands::settings::api_server_restart,
            // v2.35.1：Web 端访问配置（局域网开关 / 重置口令）
            commands::web::web_config_get,
            commands::web::web_config_set,
            commands::web::web_password_set,
            commands::backup::backup_create,
              commands::backup::backup_list,
              // T-3030 / v2.12.0：备份到用户指定完整 zip 路径（前端 save dialog 选定）
              commands::backup::backup_create_to_path,
              // T-3030 / v2.12.0：数据恢复（自动重启）
              commands::backup::backup_restore,
              // T-3031 / v2.12.1：备份历史（最近 20 条用户选定路径）
              commands::backup::backup_history,
              commands::backup::backup_history_clear,
            // T-3030 / v2.12.0：应用重启（数据恢复/数据目录迁移成功后调用）
            commands::util::app_restart,
            commands::dashboard::dashboard_stats,
            commands::ai::ai_chat,
            // v2.26.0 / T-3093-5：流式 AI chat（替代 ai_chat 的默认前端路径）
            commands::ai::ai_chat_stream,
            // v2.26.0 / T-3093-6：用户中途取消（停止生成）
            commands::ai::ai_chat_cancel,
            commands::ai::ai_test_connection,
            commands::ai::ai_placeholders_list,
            // v2.11.0：列出 AI 工具（前端展示 / 调试）
            commands::ai::ai_tools_list,
            // v2.11.0：灵魂三件套
            commands::ai_soul::ai_soul_read,
            commands::ai_soul::ai_soul_write,
            commands::ai_soul::ai_soul_reset,
            commands::ai_soul::ai_soul_open_in_editor,
            commands::ai_soul::ai_soul_meta,
            // v2.11.0 T-3003：AI 记忆系统
            commands::ai_memory::ai_memory_list,
            commands::ai_memory::ai_memory_get,
            commands::ai_memory::ai_memory_create,
            commands::ai_memory::ai_memory_update,
            commands::ai_memory::ai_memory_delete,
            commands::ai_memory::ai_memory_set_enabled,
            commands::ai_memory::ai_memory_kind_stats,
            commands::ai_memory::ai_memory_prompt_items,
            commands::ai_memory::ai_memory_meta,
            // v2.11.0 T-3004：AI 技能系统
            commands::ai_skill::ai_skill_list,
            commands::ai_skill::ai_skill_list_enabled,
            commands::ai_skill::ai_skill_list_triggers,
            commands::ai_skill::ai_skill_find,
            commands::ai_skill::ai_skill_read,
            commands::ai_skill::ai_skill_write,
            commands::ai_skill::ai_skill_set_enabled,
            commands::ai_skill::ai_skill_delete,
            commands::ai_skill::ai_skill_open_dir,
            commands::ai_skill::ai_skill_meta,
            // v2.11.0 T-3005：AI 多对话历史
            commands::ai_conversation::ai_conversation_list,
            commands::ai_conversation::ai_conversation_get,
            commands::ai_conversation::ai_conversation_create,
            commands::ai_conversation::ai_conversation_rename,
            commands::ai_conversation::ai_conversation_delete,
            commands::ai_conversation::ai_conversation_archive,
            commands::ai_conversation::ai_conversation_messages,
            commands::ai_conversation::ai_conversation_append_message,
            commands::ai_conversation::ai_conversation_delete_message,
            commands::ai_conversation::ai_conversation_compress,
            commands::ai_conversation::ai_conversation_meta,
            commands::util::util_open,
            // v2.10.1：CLI 信息（设置页「CLI 工具」分类）
            commands::util::cli_get_info,
            // T-3016 / v2.11.9：前端「退出登录」菜单触发，关闭整个 Vada 应用
            commands::util::app_exit,
            commands::reminder::reminder_set,
            commands::reminder::reminder_get,
            commands::reminder::reminder_remove,
            // v2.28.6：弹窗页面 mount 后主动拉取待显示数据（修复事件丢失导致的空白弹窗）
            commands::reminder::reminder_popup_data,
            commands::reminder::snooze_popup_data,
            commands::reminder::reminder_show,
            commands::reminder::reminder_snooze,
            commands::reminder::reminder_dismiss,
            // v2.6.8 / 任务 41-22：稍后提醒独立弹窗
            commands::reminder::reminder_show_snooze,
            commands::reminder::reminder_dismiss_snooze,
            // v2.6.9 / 任务 41-23：仅关闭 snooze 弹窗（不影响主弹窗）
            commands::reminder::reminder_dismiss_snooze_only,
            // v2.31.0 / T-3125：上下班作息提醒弹窗
            commands::work_reminder::work_reminder_preview,
            commands::work_reminder::work_reminder_popup_data,
            commands::work_reminder::work_reminder_dismiss,
            // v2.32.0 / T-3126：喝水 / 站立提醒
            commands::water_reminder::water_reminder_preview,
            commands::water_reminder::water_reminder_popup_data,
            commands::water_reminder::water_reminder_dismiss,
            commands::water_reminder::water_log_add,
            commands::water_reminder::water_summary_today,
            commands::water_reminder::water_summary_recent,
            commands::sub_task::sub_task_create,
            commands::sub_task::sub_task_list,
            commands::sub_task::sub_task_update,
            commands::sub_task::sub_task_toggle_complete,
            commands::sub_task::sub_task_delete,
            // T-1071 / v2.6.20：任务状态自定义字典
            commands::task_status::task_status_list,
            commands::task_status::task_status_create,
            commands::task_status::task_status_update,
            commands::task_status::task_status_delete,
            commands::task_status::task_status_reorder,
            // T-1100 / v2.7.0：快捷录入 — AI 解析 + 窗口管理
            commands::ai_extract::ai_extract_task,
            commands::quick_add::quick_add_show,
            commands::quick_add::quick_add_hide,
            // T-1100 / v2.7.3 重构：父窗口高度自适应（textarea 内容 → 窗口高度）
            commands::quick_add::quick_add_set_height,
            // T-1100 / v2.7.8：AI 后台处理（立即创建 + 后台 AI 解析 + 事件驱动刷新）
            commands::quick_add::quick_add_ai_process,
            // v2.7.6 / T-1100 移除：picker 独立子窗口命令（picker 改为前端内联下拉）
        ])
        .run(tauri::generate_context!())
        .expect("Tauri 启动失败");
}

#[cfg(test)]
mod tests {
    //! v2.7.0 / T-1100：快捷键字符串解析测试
    //!
    //! 覆盖常见格式（大小写不敏感、修饰键别名、字母/数字/F1-F12/命名键）。

    use super::*;

    #[test]
    fn parses_default_alt_f() {
        let s = parse_hotkey_string("Alt+F").expect("应解析成功");
        assert_eq!(s.key, Code::KeyF);
        assert_eq!(s.mods, Modifiers::ALT);
    }

    #[test]
    fn parses_case_insensitive() {
        let s = parse_hotkey_string("alt+f").expect("应解析成功");
        assert_eq!(s.key, Code::KeyF);
        assert_eq!(s.mods, Modifiers::ALT);

        let s = parse_hotkey_string("ALT+Q").expect("应解析成功");
        assert_eq!(s.key, Code::KeyQ);
    }

    #[test]
    fn parses_ctrl_shift_combo() {
        let s = parse_hotkey_string("Ctrl+Shift+A").expect("应解析成功");
        assert_eq!(s.key, Code::KeyA);
        assert!(s.mods.contains(Modifiers::CONTROL));
        assert!(s.mods.contains(Modifiers::SHIFT));
    }

    #[test]
    fn parses_super_key_aliases() {
        let s = parse_hotkey_string("Cmd+Q").expect("应解析成功");
        assert_eq!(s.key, Code::KeyQ);
        assert!(s.mods.contains(Modifiers::SUPER));

        let s = parse_hotkey_string("Meta+Q").expect("应解析成功");
        assert!(s.mods.contains(Modifiers::SUPER));
    }

    #[test]
    fn parses_function_keys() {
        let s = parse_hotkey_string("F1").expect("应解析成功");
        assert_eq!(s.key, Code::F1);
        let s = parse_hotkey_string("Alt+F12").expect("应解析成功");
        assert_eq!(s.key, Code::F12);
    }

    #[test]
    fn parses_digit_keys() {
        let s = parse_hotkey_string("Alt+1").expect("应解析成功");
        assert_eq!(s.key, Code::Digit1);
    }

    #[test]
    fn parses_named_keys() {
        let s = parse_hotkey_string("Space").expect("应解析成功");
        assert_eq!(s.key, Code::Space);
        let s = parse_hotkey_string("Esc").expect("应解析成功");
        assert_eq!(s.key, Code::Escape);
    }

    #[test]
    fn rejects_empty_string() {
        assert!(parse_hotkey_string("").is_none());
        assert!(parse_hotkey_string("   ").is_none());
    }

    #[test]
    fn rejects_unknown_key() {
        // 中文主键无法映射
        assert!(parse_hotkey_string("Alt+你").is_none());
        // 不存在的 F 编号
        assert!(parse_hotkey_string("F99").is_none());
    }

    #[test]
    fn rejects_multiple_main_keys() {
        // 两个主键不合法
        assert!(parse_hotkey_string("Alt+A+B").is_none());
    }

    #[test]
    fn pure_modifier_only_returns_none() {
        // 没有主键
        assert!(parse_hotkey_string("Alt").is_none());
        assert!(parse_hotkey_string("Ctrl+Shift").is_none());
    }
}
