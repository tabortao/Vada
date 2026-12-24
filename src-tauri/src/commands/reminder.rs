//! 任务提醒 IPC 命令
//!
//! - reminder_set / reminder_get / reminder_remove：CRUD
//! - reminder_show：创建提醒弹出窗口（右下角）
//! - reminder_show_snooze：创建稍后提醒独立弹窗（主弹窗上方）
//! - reminder_snooze：稍后提醒
//! - reminder_dismiss：关闭提醒窗口
//! - reminder_dismiss_snooze：关闭稍后提醒 + 主提醒两个窗口

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::db::models::reminder::{DueReminder, ReminderInput, ReminderSnoozeInput, TaskReminder};
use crate::services::reminder_service::ReminderService;
use crate::utils::error::CmdResult;
use crate::AppState;

const POPUP_LABEL: &str = "reminder-popup";
/// v2.6.8 / 任务 41-22：稍后提醒独立弹窗的 Tauri 窗口 label
const SNOOZE_POPUP_LABEL: &str = "snooze-popup";
/// 弹窗宽度（v2.6.6 / 任务 41-20：用户要求 300px）
const POPUP_WIDTH: f64 = 300.0;
/// 窗口高度（v2.6.6 / 任务 41-20：用户要求 150px，关闭态 = 展开态）
const POPUP_MIN_HEIGHT: f64 = 150.0;
const TASKBAR_HEIGHT: f64 = 48.0; // 预留任务栏高度，避免遮挡

// v2.6.10 / 任务 41-24：稍后提醒弹窗尺寸与「稍后提醒」按钮对齐
/// snooze 弹窗宽度 = 「稍后提醒」按钮宽度 = (POPUP_WIDTH - 2*10 - 6) / 2 = 137
/// 主弹窗布局：p-2.5(10) + 按钮行 gap-1.5(6) + 2 个 flex-1 按钮（各 137px）
const SNOOZE_POPUP_WIDTH: f64 = 137.0;
/// snooze 弹窗高度（padding 16 + 6 个选项 × 36px = 232px）
const SNOOZE_POPUP_HEIGHT: f64 = 232.0;
/// 主弹窗顶部到「稍后提醒」按钮顶部的距离
/// = padding-top(10) + 头部(~20) + my-1.5(12) + flex-1(70) = 112
const SNOOZE_BUTTON_TOP_OFFSET: f64 = 112.0;
/// v2.6.10 / 任务 41-24：主弹窗左边到「稍后提醒」按钮左边的距离
/// = padding-left(10) + 完成按钮宽(137) + gap(6) = 153
const SNOOZE_BUTTON_LEFT_OFFSET: f64 = 153.0;

/// 弹窗待取数据 + 窗口创建锁（v2.28.6）
///
/// 背景：窗口 webview 加载与前端 `listen` 注册的先后顺序不确定。后端 `emit`
/// 时若监听器尚未注册，事件会被永久丢弃（Tauri 事件不重放），弹窗就会卡在
/// 「加载中…」。这里保存一份最新数据，前端 mount 后通过
/// `reminder_popup_data` / `snooze_popup_data` 主动拉取，消除该竞态。
///
/// 两个 `*_lock` 串行化同一 label 的窗口创建：并发 build 同名窗口时第二次
/// 会直接失败；旧实现「先 close 再 build」在销毁完成前也可能撞名。
#[derive(Default)]
pub struct PopupPayloads {
    reminder: std::sync::Mutex<Option<DueReminder>>,
    snooze: std::sync::Mutex<Option<SnoozePopupInput>>,
    reminder_lock: tokio::sync::Mutex<()>,
    snooze_lock: tokio::sync::Mutex<()>,
}

/// v2.6.6 / 任务 41-20：内嵌应用图标（src-tauri/icons/32x32.png 的 base64）
/// 编译期嵌入，运行时无需文件路径解析（dev / production 一致）。
/// 长度 2812 字符，与 src-tauri/icons/32x32.png（2108 bytes）base64 编码后完全一致。
/// v2.6.5 的常量长度 2714 字符（丢失 98 字符 + 笔误）→ base64 解码后 PNG 损坏 → 图标不显示。
const ICON_BASE64_PNG: &str = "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";

/// 构造 data URL（前端直接用于 `<img src>`，无需文件路径）
fn build_app_icon_data_url() -> String {
    format!("data:image/png;base64,{}", ICON_BASE64_PNG)
}

fn service(state: &State<'_, AppState>) -> ReminderService {
    ReminderService::new(state.sea.clone())
}

/// 设置提醒（upsert）
#[tauri::command]
pub async fn reminder_set(
    state: State<'_, AppState>,
    input: ReminderInput,
) -> CmdResult<TaskReminder> {
    service(&state).set(input).await
}

/// 获取任务的提醒
#[tauri::command]
pub async fn reminder_get(
    state: State<'_, AppState>,
    task_id: String,
    sub_task_id: Option<String>,
) -> CmdResult<Option<TaskReminder>> {
    service(&state).get(&task_id, sub_task_id.as_deref()).await
}

/// 删除提醒
#[tauri::command]
pub async fn reminder_remove(
    state: State<'_, AppState>,
    task_id: String,
    sub_task_id: Option<String>,
) -> CmdResult<()> {
    service(&state).remove(&task_id, sub_task_id.as_deref()).await
}

/// 弹出提醒窗口（桌面右下角 / 上次保存位置）
///
/// 创建 Tauri 子窗口（置顶、不在任务栏显示），
/// 定位到屏幕右下角（上移避免遮挡任务栏），
/// v2.6.5 / 任务 41-19：参考滴答清单缩小窗口（280×110），圆角透明背景，自绘标题栏。
/// v2.6.10 / 任务 41-24：优先使用 `settings.reminder_popup_position` 中保存的
/// 上次拖动位置（None 时回退到默认右下角）；监听 `WindowEvent::Moved`
/// 把新位置写回 settings，下次提醒沿用。
#[tauri::command]
pub async fn reminder_show(
    app: AppHandle,
    task_id: String,
    task_title: String,
    sub_task_id: Option<String>,
    sub_task_title: Option<String>,
) -> Result<(), String> {
    show_reminder_popup(
        &app,
        DueReminder {
            task_id,
            task_title,
            remind_at: crate::utils::id::now_iso(),
            sub_task_id,
            sub_task_title,
            app_icon_data_url: build_app_icon_data_url(),
        },
    )
    .await
}

/// 创建 / 复用主提醒弹窗（v2.28.6）
///
/// 数据送达策略（替代旧的「固定延时 500ms 后 emit」）：
/// 1. 先把数据写入 [`PopupPayloads`]，前端 mount 后主动拉取，**不依赖事件时序**；
/// 2. 窗口已存在时直接复用并 `emit` 更新，绝不 close/build 同 label（消除竞态）；
/// 3. 事件仅作为「窗口已加载完成」时的即时更新通道，丢失也无影响。
pub(crate) async fn show_reminder_popup(
    app: &AppHandle,
    mut data: DueReminder,
) -> Result<(), String> {
    tracing::info!(
        task_id = %data.task_id,
        sub_task_id = ?data.sub_task_id,
        "show_reminder_popup: 收到弹窗请求"
    );

    if data.app_icon_data_url.is_empty() {
        data.app_icon_data_url = build_app_icon_data_url();
    }

    let popup_state = app.state::<PopupPayloads>();
    let _guard = popup_state.reminder_lock.lock().await;

    {
        let mut pending = popup_state
            .reminder
            .lock()
            .map_err(|_| "提醒弹窗数据锁异常".to_string())?;
        *pending = Some(data.clone());
    }

    // 已存在窗口 → 复用（更新数据 + 置顶），避免旧窗口销毁未完成时重建失败
    if let Some(win) = app.get_webview_window(POPUP_LABEL) {
        tracing::info!("show_reminder_popup: 复用已存在的提醒窗口");
        let _ = win.emit("reminder:popup-data", data);
        // v2.42.0：通知弹窗不抢焦点（避免打断用户正在进行的输入）
        let _ = win.show();
        return Ok(());
    }

    // v2.6.10 / 任务 41-24：优先使用 settings 中保存的上次拖动位置，
    // 否则回退到默认右下角位置（上移预留任务栏高度避免遮挡）。
    let state = app.state::<AppState>();
    let (x, y) = match state.settings.get().await {
        Ok(s) => s.reminder_popup_position.unwrap_or_else(|| {
            get_bottom_right_position(app, POPUP_WIDTH, POPUP_MIN_HEIGHT)
        }),
        Err(e) => {
            tracing::error!("show_reminder_popup: 读取设置失败，使用默认位置: {e}");
            get_bottom_right_position(app, POPUP_WIDTH, POPUP_MIN_HEIGHT)
        }
    };
    tracing::info!(x, y, "show_reminder_popup: 窗口位置");

    // 创建新窗口（高度自适应，min_height 防止内容截断）
    // v2.6.6：取消原生标题栏，自绘顶部 + 拖动区域；透明背景 + 圆角（CSS border-radius）
    let window = build_popup_window(POPUP_LABEL, || {
        WebviewWindowBuilder::new(app, POPUP_LABEL, WebviewUrl::App("reminder-popup".into()))
            .title("任务提醒")
            .inner_size(POPUP_WIDTH, POPUP_MIN_HEIGHT)
            .position(x, y)
            .resizable(false)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            // v2.42.0：通知弹窗不抢焦点（Windows: WS_EX_NOACTIVATE，show 不激活窗口）
            .focused(false)
            .focusable(false)
            .shadow(false)
            .visible(false)
            .build()
    })
    .await
    .map_err(|e| {
        tracing::error!("show_reminder_popup: {e}");
        e
    })?;

    // v2.6.10 / 任务 41-24：监听窗口移动事件，持久化新位置。
    // 用 `Moved` 事件而非 `CloseRequested`：拖动过程中实时保存，
    // 即使应用异常退出（如直接 kill）也能保留最后位置。
    // 去重：仅当新位置 ≠ 已保存位置时才写库（拖动一次可能触发数十次事件）。
    let app_handle_for_event = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Moved(pos) = event {
            let new_pos = (pos.x as f64, pos.y as f64);
            let app_handle = app_handle_for_event.clone();
            tauri::async_runtime::spawn(async move {
                let st = app_handle.state::<AppState>();
                let mut settings = match st.settings.get().await {
                    Ok(s) => s,
                    Err(e) => {
                        tracing::error!("show_reminder_popup: 读取设置失败: {e}");
                        return;
                    }
                };
                if settings.reminder_popup_position == Some(new_pos) {
                    return;
                }
                settings.reminder_popup_position = Some(new_pos);
                if let Err(e) = st.settings.update(settings).await {
                    tracing::error!("show_reminder_popup: 保存提醒弹窗位置失败: {e}");
                }
            });
        }
    });

    // best-effort：若页面已注册监听则立即刷新；未注册时由前端拉取兜底
    let _ = window.emit("reminder:popup-data", data);

    // 兜底显示：正常情况下主入口在 React mount 后自行 show，
    // 这里防止前端脚本异常导致窗口永远不可见。
    let fallback_window = window.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(2000)).await;
        if matches!(fallback_window.is_visible(), Ok(false)) {
            tracing::warn!("show_reminder_popup: 前端未主动显示窗口，执行兜底 show");
            let _ = fallback_window.show();
        }
    });

    Ok(())
}

/// 前端 mount 后主动拉取主提醒弹窗数据（v2.28.6）
#[tauri::command]
pub fn reminder_popup_data(state: State<'_, PopupPayloads>) -> Option<DueReminder> {
    state.reminder.lock().ok().and_then(|pending| pending.clone())
}

/// 创建弹窗窗口；同 label 窗口仍在销毁中时自动重试（v2.28.6）
///
/// 正常关闭都走带锁的 dismiss 命令，但用户可能用 Alt+F4 等系统方式关闭，
/// 此时销毁是异步的，紧接着的新提醒 build 会撞名失败。重试可兜住该窗口期。
async fn build_popup_window<F>(label: &str, mut build: F) -> Result<tauri::WebviewWindow, String>
where
    F: FnMut() -> tauri::Result<tauri::WebviewWindow>,
{
    let mut last_error = String::new();
    for attempt in 0..5 {
        match build() {
            Ok(window) => return Ok(window),
            Err(e) => {
                last_error = e.to_string();
                tracing::warn!(label, attempt, "创建弹窗失败，100ms 后重试: {e}");
                tokio::time::sleep(std::time::Duration::from_millis(100)).await;
            }
        }
    }
    Err(format!("创建弹窗失败（{label}）: {last_error}"))
}

/// 关闭指定弹窗并等待窗口真正销毁（v2.28.6）
///
/// `close()` 只是发起关闭请求；在窗口从 `get_webview_window` 消失前重建
/// 同 label 会失败。调用方需持有对应窗口创建锁，避免与其他创建流程交错。
async fn close_popup_and_wait(app: &AppHandle, label: &str) {
    if let Some(win) = app.get_webview_window(label) {
        let _ = win.close();
        for _ in 0..40 {
            tokio::time::sleep(std::time::Duration::from_millis(25)).await;
            if app.get_webview_window(label).is_none() {
                return;
            }
        }
        tracing::warn!(label, "关闭弹窗等待超时，窗口可能仍在销毁中");
    }
}

/// 计算桌面右下角窗口位置（留边距 + 上移避免遮挡任务栏）
fn get_bottom_right_position(app: &AppHandle, width: f64, height: f64) -> (f64, f64) {
    if let Some(monitor) = app.primary_monitor().ok().flatten() {
        let size = monitor.size();
        let pos = monitor.position();
        let scale = monitor.scale_factor();
        let x = pos.x as f64 + (size.width as f64 / scale) - width - 16.0;
        // 上移 TASKBAR_HEIGHT 避免遮挡 Windows 任务栏
        let y = pos.y as f64 + (size.height as f64 / scale) - height - 16.0 - TASKBAR_HEIGHT;
        (x.max(0.0), y.max(0.0))
    } else {
        // 兜底：假设 1920x1080
        (1920.0 - width - 16.0, 1080.0 - height - 16.0 - TASKBAR_HEIGHT)
    }
}

/// 稍后提醒（设置新的 remind_at）
#[tauri::command]
pub async fn reminder_snooze(
    state: State<'_, AppState>,
    input: ReminderSnoozeInput,
) -> CmdResult<TaskReminder> {
    service(&state).snooze(input).await
}

/// 关闭提醒窗口
#[tauri::command]
pub async fn reminder_dismiss(app: AppHandle) -> Result<(), String> {
    let popup_state = app.state::<PopupPayloads>();
    let _guard = popup_state.reminder_lock.lock().await;
    close_popup_and_wait(&app, POPUP_LABEL).await;
    if let Ok(mut pending) = popup_state.reminder.lock() {
        *pending = None;
    }
    Ok(())
}

/// v2.6.8 / 任务 41-22：弹出稍后提醒独立子窗口
///
/// 与 `reminder_show` 不同：snooze 弹窗显示在**主弹窗「稍后提醒」按钮上方**，
/// 不替换主弹窗的浮动菜单（v2.6.7 浮动菜单受限于主弹窗 300×150 尺寸被裁剪）。
/// 独立窗口自适应高度（232px = 6 选项 + padding），不被主弹窗尺寸拦截。
///
/// v2.6.9 / 任务 41-23 修正定位：snooze 弹窗底部紧贴「稍后提醒」按钮上方
/// （snooze 弹窗底部 = 按钮顶部 - SNOOZE_POPUP_GAP(8)，
///  snooze 弹窗与主弹窗重叠部分覆盖按钮上方的中间区域，视觉上"靠近"按钮）
///
/// v2.6.10 / 任务 41-24 最终修正：
/// - snooze 弹窗宽度 = 「稍后提醒」按钮宽度 = 137px（去掉之前的 8px gap）
/// - snooze 弹窗 x 与「稍后提醒」按钮左边缘对齐（x = main_popup_x + 153）
/// - snooze 弹窗底部紧贴「稍后提醒」按钮顶部（无间距）
#[tauri::command]
pub async fn reminder_show_snooze(
    app: AppHandle,
    task_id: String,
    sub_task_id: Option<String>,
) -> Result<(), String> {
    show_snooze_popup(&app, task_id, sub_task_id).await
}

/// 创建 / 复用稍后提醒弹窗（v2.28.6，数据送达策略同 [`show_reminder_popup`]）
pub(crate) async fn show_snooze_popup(
    app: &AppHandle,
    task_id: String,
    sub_task_id: Option<String>,
) -> Result<(), String> {
    tracing::info!(
        task_id = %task_id,
        sub_task_id = ?sub_task_id,
        "show_snooze_popup: 收到弹窗请求"
    );

    let popup_state = app.state::<PopupPayloads>();
    let _guard = popup_state.snooze_lock.lock().await;

    let data = SnoozePopupInput {
        task_id,
        sub_task_id,
    };

    {
        let mut pending = popup_state
            .snooze
            .lock()
            .map_err(|_| "稍后提醒数据锁异常".to_string())?;
        *pending = Some(data.clone());
    }

    // 计算 snooze 弹窗位置（v2.6.10 / 任务 41-24 最终方案）：
    // - x：与「稍后提醒」按钮左边缘对齐（x = main_popup_x + SNOOZE_BUTTON_LEFT_OFFSET = main_popup_x + 153）
    // - y：snooze 弹窗底部紧贴「稍后提醒」按钮顶部（无间距）
    //   y = main_popup_y + SNOOZE_BUTTON_TOP_OFFSET - SNOOZE_POPUP_HEIGHT = main_popup_y + 112 - 232 = main_popup_y - 120
    // 视觉效果：snooze 弹窗与「稍后提醒」按钮同列（水平居中对齐），底部紧贴按钮顶部
    let (snooze_x, snooze_y) = if let Some(main) = app.get_webview_window(POPUP_LABEL) {
        // v2.6.10：snooze 弹窗 x = 主弹窗 x + 「稍后提醒」按钮 x 偏移（153）
        //  等价于"snooze 弹窗右边缘 = 「稍后提醒」按钮右边缘"（二者同宽 137）
        // v2.6.10：snooze 弹窗底部紧贴「稍后提醒」按钮顶部（无 gap）
        match main.outer_position() {
            Ok(pos) => {
                let x = pos.x as f64 + SNOOZE_BUTTON_LEFT_OFFSET;
                let y = pos.y as f64 + SNOOZE_BUTTON_TOP_OFFSET - SNOOZE_POPUP_HEIGHT;
                (x, y.max(0.0))
            }
            Err(_) => {
                // 兜底：定位到屏幕右下角（与主弹窗同位置）
                get_bottom_right_position(app, SNOOZE_POPUP_WIDTH, SNOOZE_POPUP_HEIGHT)
            }
        }
    } else {
        // 兜底：主弹窗不存在时定位到屏幕右下角
        get_bottom_right_position(app, SNOOZE_POPUP_WIDTH, SNOOZE_POPUP_HEIGHT)
    };
    tracing::info!(snooze_x, snooze_y, "show_snooze_popup: snooze 窗口位置");

    // 已存在窗口 → 复用并跟随主弹窗重新定位，避免销毁重建竞态
    if let Some(win) = app.get_webview_window(SNOOZE_POPUP_LABEL) {
        tracing::info!("show_snooze_popup: 复用已存在的 snooze 窗口");
        let _ = win.set_position(tauri::LogicalPosition::new(snooze_x, snooze_y));
        let _ = win.emit("snooze:popup-data", data);
        // v2.42.0：通知弹窗不抢焦点（避免打断用户正在进行的输入）
        let _ = win.show();
        return Ok(());
    }

    // 创建新窗口：取消原生标题栏 + 透明背景 + 圆角（CSS）+ 置顶 + 不在任务栏显示
    let window = build_popup_window(SNOOZE_POPUP_LABEL, || {
        WebviewWindowBuilder::new(
            app,
            SNOOZE_POPUP_LABEL,
            WebviewUrl::App("snooze-popup".into()),
        )
        .title("稍后提醒")
        .inner_size(SNOOZE_POPUP_WIDTH, SNOOZE_POPUP_HEIGHT)
        .position(snooze_x, snooze_y)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        // v2.42.0：通知弹窗不抢焦点（Windows: WS_EX_NOACTIVATE，show 不激活窗口）
        .focused(false)
        .focusable(false)
        .shadow(false)
        .visible(false)
        .build()
    })
    .await
    .map_err(|e| {
        tracing::error!("show_snooze_popup: {e}");
        e
    })?;

    let _ = window.emit("snooze:popup-data", data);

    let fallback_window = window.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(2000)).await;
        if matches!(fallback_window.is_visible(), Ok(false)) {
            tracing::warn!("show_snooze_popup: 前端未主动显示窗口，执行兜底 show");
            let _ = fallback_window.show();
        }
    });

    Ok(())
}

/// 前端 mount 后主动拉取稍后提醒弹窗数据（v2.28.6）
#[tauri::command]
pub fn snooze_popup_data(state: State<'_, PopupPayloads>) -> Option<SnoozePopupInput> {
    state.snooze.lock().ok().and_then(|pending| pending.clone())
}

/// v2.6.8 / 任务 41-22：关闭稍后提醒 + 主提醒两个窗口
///
/// 用户点击 snooze 弹窗的**预设选项**后调用此命令（设置完延迟后两个窗口都关）
#[tauri::command]
pub async fn reminder_dismiss_snooze(app: AppHandle) -> Result<(), String> {
    let popup_state = app.state::<PopupPayloads>();
    // 固定锁顺序（main → snooze），与 show 路径单锁获取不构成死锁
    let _reminder_guard = popup_state.reminder_lock.lock().await;
    let _snooze_guard = popup_state.snooze_lock.lock().await;
    close_popup_and_wait(&app, SNOOZE_POPUP_LABEL).await;
    close_popup_and_wait(&app, POPUP_LABEL).await;
    if let Ok(mut pending) = popup_state.snooze.lock() {
        *pending = None;
    }
    if let Ok(mut pending) = popup_state.reminder.lock() {
        *pending = None;
    }
    Ok(())
}

/// v2.6.9 / 任务 41-23：仅关闭稍后提醒弹窗（**不关闭主提醒弹窗**）
///
/// 用户点击 snooze 弹窗**右上角 X 关闭按钮**时调用此命令：
/// - 用户可能误点 X 想取消操作，此时应保留主弹窗让其重新选择「完成 / 稍后提醒 / 关闭」
/// - 关闭 snooze 弹窗即可，不影响主弹窗
#[tauri::command]
pub async fn reminder_dismiss_snooze_only(app: AppHandle) -> Result<(), String> {
    let popup_state = app.state::<PopupPayloads>();
    let _guard = popup_state.snooze_lock.lock().await;
    close_popup_and_wait(&app, SNOOZE_POPUP_LABEL).await;
    if let Ok(mut pending) = popup_state.snooze.lock() {
        *pending = None;
    }
    Ok(())
}

/// v2.6.8 / 任务 41-22：稍后提醒弹窗接收的数据 payload
#[derive(serde::Serialize, Clone, Debug)]
pub struct SnoozePopupInput {
    pub task_id: String,
    pub sub_task_id: Option<String>,
}
