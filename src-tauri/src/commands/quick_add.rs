//! v2.7.8 / T-1100 重构：快捷录入窗口命令
//!
//! ## 命令清单
//!
//! ### 父窗口（主输入窗口）
//! - `quick_add_show` — 创建/聚焦快捷录入子窗口（初始 600×120，高度由内容自适应）
//! - `quick_add_hide` — 关闭父窗口
//! - `quick_add_save_position` — 拖动时持久化窗口位置
//! - `quick_add_set_height` — 动态调整父窗口高度（textarea 内容 → 窗口高度）
//!
//! ### v2.7.8 新增：AI 后台处理
//! - `quick_add_ai_process` — 立即创建任务（用原文作 title + description）+ 后台 AI 解析 + 自动更新
//!
//! ## v2.7.6 关键变更：picker 改为内联下拉
//!
//! **之前（v2.7.2 ~ v2.7.5）**：picker 用独立 Tauri 子窗口实现（`quick-add-picker` label）
//! - 后端有 4 个 picker 命令：`quick_add_picker_show/close/get_type/select`
//! - 后端监听 `WindowEvent::Focused(false)` 200ms 延迟自动关闭
//! - **问题**：Tauri 2.x 上该监听器会立即触发 → picker 窗口"一闪就消失"
//!   即使 v2.7.5 修复了 `/quick-add-picker` 路由缺失问题，焦点问题依然存在
//!
//! **现在（v2.7.6）**：picker 是前端内联下拉（在 `QuickAddWindow` 组件内），
//! 后端只负责父窗口的生命周期。所有 picker 相关命令已移除：
//! - ❌ `quick_add_picker_show` — 已移除
//! - ❌ `quick_add_picker_close` — 已移除
//! - ❌ `quick_add_picker_get_type` — 已移除
//! - ❌ `quick_add_picker_select` — 已移除
//! - ❌ `PickerState` / `SharedPickerState` — 已移除（不再需要全局状态）
//!
//! ## v2.7.8 关键变更：AI 后台处理
//!
//! **之前（v2.7.0 ~ v2.7.7）**：用户点 AI 按钮 → 同步等 AI 返回 → 创建任务 → 关闭窗口
//! - **问题**：AI 解析需要 2-5 秒，窗口卡住等响应，用户体验差
//!
//! **现在（v2.7.8）**：
//! 1. 用户点 AI 按钮 → 调用 `quick_add_ai_process`
//! 2. **立即创建任务**（title=原文, description=原文, started_at=当前时间）
//! 3. emit `task:updated` 事件 → 主窗口立即显示任务（用户立刻看到反馈）
//! 4. 返回任务 ID（前端立即关闭窗口）
//! 5. **后台 spawn 异步任务**：
//!    - 调 `ai_extract_task` 解析
//!    - 解析后调 `task_update` 更新：title/description/started_at/due_date
//!    - 处理时间逻辑：started_at = AI识别 ?? 创建时间；due_date = AI识别 ?? (started_at + 1h)
//!    - 描述 = AI结构化 + "\n\n---\n\n原文：{原文}"
//!    - emit `task:updated` 事件 → 主窗口立即看到更新后的任务
//! 6. 错误时静默（日志记录，不更新任务）
//!
//! ## 窗口规格
//!
//! ### 父窗口（quick-add）
//! - 600 宽 × **高度自适应（120 ~ 600 物理像素）**
//! - 透明背景 + 圆角 14px（CSS `quick-add-window` 类，v2.7.6 加 `overflow: hidden` 防滚动条）
//! - 无原生标题栏（自绘顶部拖动区域）
//! - 始终置顶（避免被主窗口遮挡）
//! - 不在任务栏显示
//! - 高度由前端 `ResizeObserver` 监听 `quick-add-card` 元素 → 调 `quick_add_set_height`
//!
//! **v2.7.5 关键变更**：上限 320 → 600，让 textarea 始终撑起不被截断
//!
//! **v2.7.6 关键变更**：初始高度 90 → 120，匹配 textarea(60) + icon-row(28) + padding(24) + gap(8)
//!
//! ## 复用 `reminder.rs` 的子窗口创建 / 位置持久化模式。

use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::AppState;
use crate::ai::openai_compat::{build_from_settings, ChatMessage};
use crate::ai::prompts::build_task_extract_system_prompt;
use crate::commands::ai_extract::{parse_extracted_task, ExtractedTask};
use crate::db::models::project::Project;
use crate::db::models::reminder::ReminderInput;
use crate::db::models::task::{TaskInput, TaskUpdate};
use crate::services::project_service::ProjectService;
use crate::services::reminder_service::ReminderService;
use crate::services::task_service::TaskService;
use crate::utils::error::{AppError, CmdResult};
use crate::utils::id::now_iso;

// =====================================================================
// 常量
// =====================================================================

/// 父窗口 Tauri label（与前端 `WebviewUrl::App("quick-add")` 对应）
pub const QUICK_ADD_LABEL: &str = "quick-add";

/// 父窗口宽度（v2.7.2 / T-1100 重构：参考滴答清单快速录入 ≈ 600px）
const QUICK_ADD_WIDTH: f64 = 600.0;
/// 父窗口初始高度（v2.7.6：从 90 提升到 120，匹配 textarea + icon-row + padding）
///
/// **v2.7.6 关键变更**（用户反馈"上下/左右有拉条"）：
/// - 90 不足以容纳：textarea(60) + gap(8) + icon-row(28) + padding(24) = 120
/// - 初始 90 时内容溢出 30px → 触发 WebView 滚动条
/// - 120 刚好等于内容自然高度 → 无溢出、无滚动条
const QUICK_ADD_INITIAL_HEIGHT: f64 = 120.0;
/// 父窗口最小高度（v2.7.6：从 90 提升到 120，避免初始溢出）
const QUICK_ADD_MIN_HEIGHT: f64 = 120.0;
/// 父窗口最大高度（v2.7.5：让 textarea 始终撑起不被截断）
///
/// 600px 可容纳约 24 行（22*24+16+30+24 ≈ 600），仍能完整显示
const QUICK_ADD_MAX_HEIGHT: f64 = 600.0;

/// v2.33.0：AI 解析出明确时间后，默认提前多少分钟提醒（用户需求：提前 10 分钟）
const DEFAULT_REMINDER_ADVANCE_MINUTES: i64 = 10;

// =====================================================================
// 父窗口命令
// =====================================================================

/// 创建/聚焦快捷录入父窗口
///
/// 行为：
/// 1. 若窗口已存在 → focus + unminimize（不重建）
/// 2. 否则创建新窗口（透明、置顶、不在任务栏）
/// 3. 优先使用 `settings.quick_add_popup_position` 中保存的上次拖动位置
/// 4. 监听 `WindowEvent::Moved` 把新位置写回 settings，下次沿用
#[tauri::command]
pub async fn quick_add_show(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    tracing::info!("quick_add_show: 收到打开请求");

    // 1. 已存在则聚焦
    if let Some(win) = app.get_webview_window(QUICK_ADD_LABEL) {
        tracing::info!("quick_add_show: 窗口已存在，聚焦");
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }

    // 2. 计算初始位置（优先用户拖动位置，其次屏幕居中）
    let (x, y) = match state.settings.get().await {
        Ok(s) => s.quick_add_popup_position.unwrap_or_else(|| {
            get_center_position(&app, QUICK_ADD_WIDTH, QUICK_ADD_INITIAL_HEIGHT)
        }),
        Err(e) => {
            tracing::error!("quick_add_show: 读取设置失败，使用默认居中: {e}");
            get_center_position(&app, QUICK_ADD_WIDTH, QUICK_ADD_INITIAL_HEIGHT)
        }
    };
    tracing::info!(x, y, "quick_add_show: 窗口位置");

    // 3. 创建窗口
    let builder = WebviewWindowBuilder::new(
        &app,
        QUICK_ADD_LABEL,
        WebviewUrl::App("quick-add".into()),
    )
    .title("快捷录入")
    .inner_size(QUICK_ADD_WIDTH, QUICK_ADD_INITIAL_HEIGHT)
    .min_inner_size(QUICK_ADD_WIDTH, QUICK_ADD_MIN_HEIGHT)
    .max_inner_size(QUICK_ADD_WIDTH, QUICK_ADD_MAX_HEIGHT)
    .position(x, y)
    .resizable(false) // 高度由前端 ResizeObserver 驱动 quick_add_set_height 自适应，禁用手动拖拽
    .decorations(false) // 自绘标题栏 + 圆角
    .transparent(true) // CSS 透明背景
    .always_on_top(true) // 抢焦点
    .skip_taskbar(true) // 不在任务栏显示
    .shadow(false) // 关闭 webview 自带阴影，避免圆角旁边出现直角阴影
    .focused(true) // 立即抢焦点
    .visible(false); // 等 webview ready 再 show

    let window = builder
        .build()
        .map_err(|e| {
            tracing::error!("quick_add_show: 创建窗口失败: {e}");
            format!("创建快捷录入窗口失败: {e}")
        })?;

    // 4. 监听拖动事件 → 持久化位置
    //
    // v2.30.8：拖动过程 `WindowEvent::Moved` 会高频触发（每帧一次），
    // 旧实现每次事件都 `settings.get()` + 整对象 `update()`，既是写放大，
    // 又容易与设置页的整对象写入互相覆盖（丢更新）。
    // 这里改为 400ms 防抖：只保留最新位置，等拖动停止后写一次。
    let pending_pos: Arc<std::sync::Mutex<Option<(f64, f64)>>> =
        Arc::new(std::sync::Mutex::new(None));
    let generation = Arc::new(std::sync::atomic::AtomicU64::new(0));
    let app_handle_for_event = app.clone();
    let pending_for_event = pending_pos.clone();
    let generation_for_event = generation.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Moved(pos) = event {
            if let Ok(mut guard) = pending_for_event.lock() {
                *guard = Some((pos.x as f64, pos.y as f64));
            }
            let my_generation =
                generation_for_event.fetch_add(1, std::sync::atomic::Ordering::SeqCst) + 1;
            let app_handle = app_handle_for_event.clone();
            let pending = pending_for_event.clone();
            let generation = generation_for_event.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_millis(400)).await;
                // 拖动仍在进行（有更新的事件）→ 本次放弃，由最后一次事件负责落库
                if generation.load(std::sync::atomic::Ordering::SeqCst) != my_generation {
                    return;
                }
                let new_pos = match pending.lock() {
                    Ok(mut p) => p.take(),
                    Err(_) => None,
                };
                let Some(new_pos) = new_pos else { return };
                let st = app_handle.state::<AppState>();
                let mut settings = match st.settings.get().await {
                    Ok(s) => s,
                    Err(e) => {
                        tracing::error!("quick_add_show: 读取设置失败: {e}");
                        return;
                    }
                };
                if settings.quick_add_popup_position == Some(new_pos) {
                    return;
                }
                settings.quick_add_popup_position = Some(new_pos);
                if let Err(e) = st.settings.update(settings).await {
                    tracing::error!("quick_add_show: 保存位置失败: {e}");
                }
            });
        }
    });

    // 5. 延时 300ms 显示（等 webview JS 挂载完成）
    let app_handle_for_show = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
        if let Some(win) = app_handle_for_show.get_webview_window(QUICK_ADD_LABEL) {
            if let Err(e) = win.show() {
                tracing::error!("quick_add_show: show 失败: {e}");
            }
        }
    });

    Ok(())
}

/// 关闭快捷录入父窗口
#[tauri::command]
pub async fn quick_add_hide(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(QUICK_ADD_LABEL) {
        let _ = win.close();
    }
    Ok(())
}

/// 动态调整快捷录入父窗口高度
///
/// 行为：
/// 1. 将 `height` 限制在 [QUICK_ADD_MIN_HEIGHT, QUICK_ADD_MAX_HEIGHT] 之间（保护窗口）
/// 2. 调用 `set_size` 仅改变高度（宽度固定为 QUICK_ADD_WIDTH），位置保持不变
/// 3. 若父窗口不存在则忽略（不报错，避免快速重入时崩溃）
///
/// 由前端 `ResizeObserver` 监听 `quick-add-card` 元素高度变化时调用，
/// 实现"输入框多行 → 窗口自适应变高"的效果。
#[tauri::command]
pub async fn quick_add_set_height(
    app: AppHandle,
    height: f64,
) -> Result<(), String> {
    // 1. 限制在保护区间
    let new_height = height.clamp(QUICK_ADD_MIN_HEIGHT, QUICK_ADD_MAX_HEIGHT);

    // 2. 调整父窗口高度（仅高度，宽度固定）
    let parent = match app.get_webview_window(QUICK_ADD_LABEL) {
        Some(w) => w,
        None => {
            // 父窗口可能已关闭，静默返回
            tracing::debug!("quick_add_set_height: 父窗口不存在，忽略");
            return Ok(());
        }
    };

    if let Err(e) = parent.set_size(tauri::LogicalSize::new(QUICK_ADD_WIDTH, new_height)) {
        tracing::error!("quick_add_set_height: set_size 失败: {e}");
        return Err(format!("调整窗口高度失败: {e}"));
    }

    Ok(())
}

// =====================================================================
// 工具函数
// =====================================================================

/// 计算屏幕居中位置（兜底：quick_add_popup_position 为 None 时使用）
fn get_center_position(app: &AppHandle, width: f64, height: f64) -> (f64, f64) {
    if let Some(monitor) = app.primary_monitor().ok().flatten() {
        let size = monitor.size();
        let pos = monitor.position();
        let scale = monitor.scale_factor();
        // 居中
        let x = pos.x as f64 + (size.width as f64 / scale - width) / 2.0;
        let y = pos.y as f64 + (size.height as f64 / scale - height) / 2.0;
        (x.max(0.0), y.max(0.0))
    } else {
        // 兜底：假设 1920x1080
        let x = (1920.0 - width) / 2.0;
        let y = (1080.0 - height) / 2.0;
        (x.max(0.0), y.max(0.0))
    }
}

/// 内部同步版本（被全局快捷键 handler 调用）
///
/// 与 `quick_add_show` 区别：不接受 `tauri::State`（因为 handler 没有 State 注入），
/// 改用 `AppHandle.state::<AppState>()` 手动获取。
pub async fn quick_add_show_sync(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<crate::AppState>();
    quick_add_show(app.clone(), state).await
}

// =====================================================================
// v2.7.8 / T-1100：AI 后台处理命令
// =====================================================================

/// v2.7.8 AI 解析入参
///
/// 与 `ExtractInput` 区别：包含任务创建需要的额外字段（项目/优先级/标签），
/// 让"立即创建 + 后台更新"完整在前端一次性传过来。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiProcessInput {
    /// 用户原始输入文本（已 trim）
    pub text: String,
    /// 项目 ID（None = 收件箱）
    pub project_id: Option<String>,
    /// 优先级
    pub priority: i32,
    /// 标签 ID 列表
    #[serde(default)]
    pub tag_ids: Vec<String>,
}

/// v2.7.8 AI 解析返回
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiProcessResult {
    /// 立即创建的任务 ID（前端可记录到 UI 状态）
    pub task_id: String,
    /// 是否已成功提交后台 AI 任务（false 表示同步创建就失败）
    pub ai_dispatched: bool,
}

/// v2.7.8 / T-1100 关键变更：AI 解析改为后台处理
///
/// **核心目标**：
/// 1. **立即创建任务**（用原文作 title + description，started_at=now）→ 用户立刻看到反馈
/// 2. **立即返回任务 ID**（前端立即关闭窗口，无 2-5 秒等待）
/// 3. **后台异步**调 AI 解析 → 处理时间逻辑 → 调 `task_update` 更新任务
/// 4. 通过 `task:updated` 事件让主窗口感知更新
///
/// **时间逻辑**（v2.7.8 用户需求"识别的时间为该任务的开始时间"）：
/// - `started_at` = AI 识别的时间 ?? 创建时间
/// - `due_date`   = AI 识别的截止 ?? (started_at + 1h)（兜底：没有截止时间自动 +1h）
///
/// **描述拼接**（v2.7.8 用户需求"任务描述需要为 AI 解析后的结构化内容+原文"）：
/// - `description` = `${aiDescription}\n\n---\n\n原文：${originalText}`
/// - 即使用户没传结构化描述，仍保留 "原文：{text}"
#[tauri::command]
pub async fn quick_add_ai_process(
    app: AppHandle,
    state: State<'_, AppState>,
    input: AiProcessInput,
) -> CmdResult<AiProcessResult> {
    let text = input.text.trim().to_string();
    if text.is_empty() {
        return Err(AppError::Invalid("输入文本不能为空".to_string()));
    }

    let task_service = TaskService::new(state.sea.clone());
    let task_input = TaskInput {
        title: text.clone(),
        description: Some(text.clone()),
        project_id: input.project_id.clone(),
        priority: input.priority,
        started_at: None, // 后端默认为创建时间
        due_date: None,   // AI 处理后再补
        estimated_minutes: None,
        is_favorite: false,
        inbox: input.project_id.is_none(),
        tag_ids: input.tag_ids.clone(),
    };

    // 1. 立即创建任务
    let created = task_service.create(task_input).await?;
    let _ = app.emit("task:updated", &created);

    // 2. 捕获需要给后台任务用的数据（避免持有 State 跨 await）
    let task_id = created.id.clone();
    let original_text = text.clone();
    // v2.33.0：用户手动选择的项目优先，仅在未选择项目时才用 AI 匹配结果
    let locked_project_id = input.project_id.clone();
    let app_handle = app.clone();

    // 3. 后台 spawn 异步任务
    tauri::async_runtime::spawn(async move {
        // 注意：在 spawn 的异步任务中，不能直接拿 State，因为 State 生命周期有限
        // 改用 AppHandle.state::<AppState>() 拿 SeaORM 连接
        let st = app_handle.state::<AppState>();
        let task_service = TaskService::new(st.sea.clone());

        // 读取 settings → 构造 AI 客户端
        let client = match st.settings.get().await {
            Ok(s) => match build_from_settings(&s) {
                Ok(c) => c,
                Err(e) => {
                    tracing::error!("quick_add_ai_process: 构造 AI 客户端失败: {e}");
                    return;
                }
            },
            Err(e) => {
                tracing::error!("quick_add_ai_process: 读取设置失败: {e}");
                return;
            }
        };

        // v2.33.0：拉取可用项目列表 → 注入 prompt，让 AI 匹配任务归属项目
        let projects = match ProjectService::new(st.sea.clone()).list(false, None).await {
            Ok(p) => p,
            Err(e) => {
                tracing::error!("quick_add_ai_process: 读取项目列表失败: {e}");
                Vec::new()
            }
        };
        let project_names: Vec<String> = projects.iter().map(|p| p.name.clone()).collect();

        // 构造 messages
        let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let user_msg = format!("当前时间：{}\n\n用户输入：\n{}", now, original_text);
        let messages = vec![
            ChatMessage::new("system", build_task_extract_system_prompt(&project_names)),
            ChatMessage::new("user", user_msg),
        ];

        // 调 AI
        let raw = match client.chat(messages).await {
            Ok(s) => s,
            Err(e) => {
                tracing::error!("quick_add_ai_process: AI 调用失败: {e}");
                return;
            }
        };

        // 解析
        let extracted: ExtractedTask = match parse_extracted_task(&raw) {
            Ok(t) => t,
            Err(e) => {
                tracing::error!("quick_add_ai_process: AI 返回解析失败: {e}");
                return;
            }
        };

        // 计算时间
        let now_iso = now_iso();
        let started_at = extracted.started_at.clone().unwrap_or_else(|| now_iso.clone());
        // v2.33.0：无明确截止时间时，有明确开始时间 → +1h；否则默认当天 18:00
        let due_date = match extracted.due_date.clone() {
            Some(d) => Some(d),
            None => match extracted.started_at.as_deref() {
                Some(start) => add_one_hour(start),
                None => Some(default_due_today_18()),
            },
        };

        // 拼接描述：AI 结构化 + 原文
        let description = if extracted.description.trim().is_empty() {
            format!("原文：{}", original_text)
        } else {
            format!("{}\n\n---\n\n原文：{}", extracted.description.trim(), original_text)
        };

        // v2.33.0：项目匹配（仅当用户在快捷录入中未手动选择项目时启用 AI 匹配）
        let matched_project_id = if locked_project_id.is_none() {
            extracted
                .project_name
                .as_deref()
                .and_then(|name| resolve_project_id(&projects, name))
        } else {
            None
        };

        // 更新任务
        let mut update = TaskUpdate {
            title: Some(extracted.title.clone()),
            description: Some(description),
            started_at: Some(started_at.clone()),
            due_date,
            ..Default::default()
        };
        if let Some(pid) = matched_project_id {
            update.project_id = Some(pid);
            update.inbox = Some(false);
        }
        match task_service.update(&task_id, update).await {
            Ok(updated) => {
                tracing::info!(
                    task_id = %task_id,
                    "quick_add_ai_process: AI 解析完成，已更新任务"
                );
                let _ = app_handle.emit("task:updated", &updated);
            }
            Err(e) => {
                tracing::error!(
                    task_id = %task_id,
                    "quick_add_ai_process: 更新任务失败: {e}"
                );
            }
        }

        // v2.33.0：AI 识别出明确时间 → 默认提前 10 分钟提醒
        if let Some(start) = extracted.started_at.as_deref() {
            if let Some(remind_at) =
                subtract_minutes_rfc3339(start, DEFAULT_REMINDER_ADVANCE_MINUTES)
            {
                let reminder_svc = ReminderService::new(st.sea.clone());
                let input = ReminderInput {
                    task_id: task_id.clone(),
                    remind_at,
                    sub_task_id: None,
                };
                if let Err(e) = reminder_svc.set(input).await {
                    tracing::warn!(
                        task_id = %task_id,
                        "quick_add_ai_process: 创建提前提醒失败: {e}"
                    );
                }
            }
        }
    });

    Ok(AiProcessResult {
        task_id: created.id,
        ai_dispatched: true,
    })
}

/// 给 ISO-8601 时间加 1 小时（v2.7.8 兜底：due_date 缺失时自动 +1h）
///
/// 接受 `2026-07-18T15:00:00` 格式（无时区），
/// 解析失败时返回 None（避免脏数据）。
fn add_one_hour(iso: &str) -> Option<String> {
    use chrono::{Duration, NaiveDateTime};
    // 先尝试无时区的 ISO-8601（与 TaskInput.started_at / due_date 一致）
    if let Ok(naive) = NaiveDateTime::parse_from_str(iso, "%Y-%m-%dT%H:%M:%S") {
        let dt_plus = naive + Duration::hours(1);
        return Some(dt_plus.format("%Y-%m-%dT%H:%M:%S").to_string());
    }
    // 兜底：尝试 RFC3339（含时区）
    use chrono::DateTime;
    if let Ok(dt) = DateTime::parse_from_rfc3339(iso) {
        let dt_plus = dt + Duration::hours(1);
        return Some(dt_plus.format("%Y-%m-%dT%H:%M:%S").to_string());
    }
    None
}

/// v2.33.0：把本地 ISO 时间减去指定分钟，返回带本地时区偏移的 RFC3339 字符串
///
/// `check_due` 用 RFC3339 与 UTC 比较；若直接传无时区的本地时间会被误当作 UTC，
/// 因此这里统一转成 `Local` 时区后再序列化（如 `2026-07-18T14:10:00+08:00`）。
fn subtract_minutes_rfc3339(iso: &str, minutes: i64) -> Option<String> {
    use chrono::{DateTime, Duration, Local, NaiveDateTime, TimeZone};

    let to_local = |naive: NaiveDateTime| Local.from_local_datetime(&naive).single();

    let dt: DateTime<Local> = if let Ok(naive) =
        NaiveDateTime::parse_from_str(iso, "%Y-%m-%dT%H:%M:%S")
    {
        to_local(naive)?
    } else if let Ok(naive) = NaiveDateTime::parse_from_str(iso, "%Y-%m-%dT%H:%M") {
        to_local(naive)?
    } else if let Ok(dt) = DateTime::parse_from_rfc3339(iso) {
        dt.with_timezone(&Local)
    } else {
        return None;
    };

    Some((dt - Duration::minutes(minutes)).to_rfc3339())
}

/// v2.33.0：默认截止时间 = 当天 18:00（本地时间，`YYYY-MM-DDTHH:mm:ss`）
fn default_due_today_18() -> String {
    use chrono::{Local, TimeZone};
    let date = Local::now().date_naive();
    match date.and_hms_opt(18, 0, 0) {
        Some(naive) => {
            let dt = Local.from_local_datetime(&naive).single();
            dt.map(|d| d.format("%Y-%m-%dT%H:%M:%S").to_string())
                .unwrap_or_else(|| format!("{}T18:00:00", date))
        }
        None => format!("{}T18:00:00", date),
    }
}

/// v2.33.0：把 AI 返回的项目名称解析为项目 ID
///
/// 匹配优先级：完整名称 → 项目编号 → 名称包含关系（双向，忽略大小写）。
/// 无法匹配时返回 None（保持任务在收件箱 / 用户选择的项目）。
fn resolve_project_id(projects: &[Project], name: &str) -> Option<String> {
    let needle = name.trim();
    if needle.is_empty() {
        return None;
    }
    let lower = needle.to_lowercase();

    // 1) 完整名称
    if let Some(p) = projects.iter().find(|p| p.name == needle) {
        return Some(p.id.clone());
    }
    // 2) 项目编号
    if let Some(p) = projects.iter().find(|p| {
        p.code
            .as_deref()
            .map(|c| c.eq_ignore_ascii_case(needle))
            .unwrap_or(false)
    }) {
        return Some(p.id.clone());
    }
    // 3) 名称包含关系（如 "上下横朗" 匹配 "P2303上下横朗"）
    if let Some(p) = projects.iter().find(|p| {
        let n = p.name.to_lowercase();
        n.contains(&lower) || lower.contains(&n)
    }) {
        return Some(p.id.clone());
    }
    None
}

// =====================================================================
// 测试
// =====================================================================

#[cfg(test)]
mod tests {
    //! v2.7.8 / T-1100 重构：单元测试
    //!
    //! 主要测常量、label、时间逻辑；
    //! 命令本身的 Tauri AppHandle 集成通过手动 e2e 验证。
    //!
    //! v2.7.6 移除：picker 状态/尺寸相关测试（picker 改为前端内联下拉）
    //!
    //! v2.7.8 新增：`add_one_hour` 时间逻辑测试（v2.7.8 关键时间规则）

    use super::*;

    #[test]
    fn labels_are_correct() {
        // 与前端 `WebviewUrl::App("xxx")` 一致
        assert_eq!(QUICK_ADD_LABEL, "quick-add");
    }

    #[test]
    fn parent_dimensions_match_design() {
        // v2.7.6：宽度固定 600，高度由前端自适应（120~600 区间）
        // v2.7.5：上限 600
        // v2.7.6：下限从 90 提升到 120（避免初始内容溢出窗口）
        assert_eq!(QUICK_ADD_WIDTH, 600.0);
        assert_eq!(QUICK_ADD_INITIAL_HEIGHT, 120.0);
        assert_eq!(QUICK_ADD_MIN_HEIGHT, 120.0);
        assert_eq!(QUICK_ADD_MAX_HEIGHT, 600.0);
        // 高度保护区间必须合理（min < max）
        assert!(QUICK_ADD_MIN_HEIGHT < QUICK_ADD_MAX_HEIGHT);
    }

    // =====================================================================
    // v2.7.8 新增：add_one_hour 时间逻辑测试
    //
    // 关键规则：AI 识别的时间作为 started_at，due_date 兜底 = started_at + 1h
    // =====================================================================

    #[test]
    fn add_one_hour_normal_case() {
        // v2.7.8：标准 1 小时后
        let out = add_one_hour("2026-07-18T15:00:00").unwrap();
        assert_eq!(out, "2026-07-18T16:00:00");
    }

    #[test]
    fn add_one_hour_crosses_midnight() {
        // v2.7.8：23:00 + 1h = 次日 00:00
        let out = add_one_hour("2026-07-18T23:00:00").unwrap();
        assert_eq!(out, "2026-07-19T00:00:00");
    }

    #[test]
    fn add_one_hour_crosses_year() {
        // v2.7.8：跨年
        let out = add_one_hour("2026-12-31T23:30:00").unwrap();
        assert_eq!(out, "2027-01-01T00:30:00");
    }

    #[test]
    fn add_one_hour_invalid_returns_none() {
        // v2.7.8：解析失败返回 None（避免脏数据）
        assert!(add_one_hour("not a date").is_none());
        assert!(add_one_hour("").is_none());
        assert!(add_one_hour("2026-13-99").is_none());
    }

    #[test]
    fn ai_process_input_serde_roundtrip() {
        // v2.7.8：quick_add_ai_process 入参序列化往返
        let input = AiProcessInput {
            text: "明天下午 3 点开项目复盘会".to_string(),
            project_id: Some("proj-1".to_string()),
            priority: 0,
            tag_ids: vec!["tag-1".to_string(), "tag-2".to_string()],
        };
        let json = serde_json::to_string(&input).unwrap();
        let parsed: AiProcessInput = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.text, input.text);
        assert_eq!(parsed.project_id, input.project_id);
        assert_eq!(parsed.priority, input.priority);
        assert_eq!(parsed.tag_ids, input.tag_ids);
    }

    #[test]
    fn ai_process_input_inbox_default() {
        // v2.7.8：project_id 缺省 = 收件箱
        let input = AiProcessInput {
            text: "买菜".to_string(),
            project_id: None,
            priority: 2,
            tag_ids: vec![],
        };
        let json = serde_json::to_string(&input).unwrap();
        assert!(json.contains("\"project_id\":null"));
    }

    #[test]
    fn ai_process_result_serde_roundtrip() {
        // v2.7.8：quick_add_ai_process 返回值序列化往返
        let result = AiProcessResult {
            task_id: "task-uuid-1234".to_string(),
            ai_dispatched: true,
        };
        let json = serde_json::to_string(&result).unwrap();
        let parsed: AiProcessResult = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.task_id, "task-uuid-1234");
        assert!(parsed.ai_dispatched);
    }

    // =====================================================================
    // v2.33.0：项目匹配 / 提前提醒 / 默认截止时间
    // =====================================================================

    fn project(id: &str, name: &str, code: Option<&str>) -> Project {
        Project {
            id: id.to_string(),
            name: name.to_string(),
            code: code.map(|c| c.to_string()),
            project_type: "other".to_string(),
            phase: "scheme".to_string(),
            client: None,
            start_date: None,
            end_date: None,
            status: "active".to_string(),
            archived_at: None,
            created_at: "2026-07-18T00:00:00".to_string(),
            updated_at: "2026-07-18T00:00:00".to_string(),
            notes: None,
            folder_path: String::new(),
            color: None,
            thumbnail_path: None,
            task_count: None,
            sort_order: 0,
        }
    }

    #[test]
    fn resolve_project_exact_name() {
        let ps = vec![
            project("p1", "P2303上下横朗", Some("P2303")),
            project("p2", "Vada", None),
        ];
        assert_eq!(
            resolve_project_id(&ps, "P2303上下横朗").as_deref(),
            Some("p1")
        );
    }

    #[test]
    fn resolve_project_by_keyword_contains() {
        let ps = vec![
            project("p1", "P2303上下横朗", Some("P2303")),
            project("p2", "Vada", None),
        ];
        // AI 返回短关键词 → 名称包含匹配
        assert_eq!(resolve_project_id(&ps, "上下横朗").as_deref(), Some("p1"));
    }

    #[test]
    fn resolve_project_by_code() {
        let ps = vec![project("p1", "P2303上下横朗", Some("P2303"))];
        assert_eq!(resolve_project_id(&ps, "p2303").as_deref(), Some("p1"));
    }

    #[test]
    fn resolve_project_no_match_returns_none() {
        let ps = vec![project("p1", "Vada", None)];
        assert!(resolve_project_id(&ps, "不存在的项目").is_none());
        assert!(resolve_project_id(&ps, "  ").is_none());
        assert!(resolve_project_id(&[], "Vada").is_none());
    }

    #[test]
    fn subtract_minutes_for_advance_reminder() {
        // v2.33.0：14:20 的会议 → 提前 10 分钟 = 14:10（带本地时区偏移）
        let out = subtract_minutes_rfc3339("2026-07-18T14:20:00", 10).unwrap();
        assert!(out.contains("2026-07-18T14:10:00"), "实际输出: {out}");
        // 短格式（无秒）也应支持
        let out = subtract_minutes_rfc3339("2026-07-18T14:20", 10).unwrap();
        assert!(out.contains("2026-07-18T14:10:00"), "实际输出: {out}");
        // 非法输入
        assert!(subtract_minutes_rfc3339("not a date", 10).is_none());
    }

    #[test]
    fn default_due_is_today_18() {
        let due = default_due_today_18();
        assert!(due.ends_with("T18:00:00"), "实际输出: {due}");
    }
}
