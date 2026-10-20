//! 任务提醒 IPC 命令
//!
//! - reminder_set / reminder_get / reminder_remove：CRUD
//! - reminder_show：创建提醒弹出窗口（右下角）
//! - reminder_show_snooze：创建稍后提醒独立弹窗（主弹窗上方）
//! - reminder_snooze：稍后提醒
//! - reminder_dismiss：关闭提醒窗口
//! - reminder_dismiss_snooze：关闭稍后提醒 + 主提醒两个窗口

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use vada_core::db::models::reminder::{DueReminder, ReminderInput, ReminderSnoozeInput, TaskReminder};
use vada_core::services::reminder_service::ReminderService;
use vada_core::utils::error::CmdResult;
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
    state: State<'_, AppState>,
    task_id: String,
    task_title: String,
    sub_task_id: Option<String>,
    sub_task_title: Option<String>,
) -> Result<(), String> {
    tracing::info!(
        task_id = %task_id,
        sub_task_id = ?sub_task_id,
        "reminder_show: 收到弹窗请求"
    );

    // 关闭旧窗口（如果存在）
    if let Some(win) = app.get_webview_window(POPUP_LABEL) {
        tracing::info!("reminder_show: 关闭旧提醒窗口");
        let _ = win.close();
    }

    // v2.6.10 / 任务 41-24：优先使用 settings 中保存的上次拖动位置，
    // 否则回退到默认右下角位置（上移预留任务栏高度避免遮挡）。
    let (x, y) = match state.settings.get().await {
        Ok(s) => s.reminder_popup_position.unwrap_or_else(|| {
            get_bottom_right_position(&app, POPUP_WIDTH, POPUP_MIN_HEIGHT)
        }),
        Err(e) => {
            tracing::error!("reminder_show: 读取设置失败，使用默认位置: {e}");
            get_bottom_right_position(&app, POPUP_WIDTH, POPUP_MIN_HEIGHT)
        }
    };
    tracing::info!(x, y, "reminder_show: 窗口位置");

    // v2.6.6：构造内嵌应用图标 data URL（编译期嵌入 32x32.png，长度 2812 字符）
    let app_icon_data_url = build_app_icon_data_url();

    // 创建新窗口（高度自适应，min_height 防止内容截断）
    // v2.6.6：取消原生标题栏，自绘顶部 + 拖动区域；透明背景 + 圆角（CSS border-radius）
    let builder = WebviewWindowBuilder::new(&app, POPUP_LABEL, WebviewUrl::App("reminder-popup".into()))
        .title("任务提醒")
        .inner_size(POPUP_WIDTH, POPUP_MIN_HEIGHT)
        .position(x, y)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .visible(false);

    let window = builder
        .build()
        .map_err(|e| {
            tracing::error!("reminder_show: 创建窗口失败: {e}");
            format!("创建提醒窗口失败: {e}")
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
                        tracing::error!("reminder_show: 读取设置失败: {e}");
                        return;
                    }
                };
                if settings.reminder_popup_position == Some(new_pos) {
                    return;
                }
                settings.reminder_popup_position = Some(new_pos);
                if let Err(e) = st.settings.update(settings).await {
                    tracing::error!("reminder_show: 保存提醒弹窗位置失败: {e}");
                }
            });
        }
    });

    tracing::info!("reminder_show: 窗口创建成功，等待 500ms 后显示");

    // 延时显示窗口 + 发送数据（等 webview 就绪）
    let app_clone = app.clone();
    let now = vada_core::utils::id::now_iso();
    let tid = task_id.clone();
    let stid = sub_task_id.clone();
    let icon = app_icon_data_url;
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        tracing::info!("reminder_show: 显示窗口并发送数据");
        if let Err(e) = window.show() {
            tracing::error!("reminder_show: 显示窗口失败: {e}");
        }
        if let Err(e) = app_clone.emit_to(
            POPUP_LABEL,
            "reminder:popup-data",
            DueReminder {
                task_id: tid,
                task_title,
                remind_at: now,
                sub_task_id: stid,
                sub_task_title,
                app_icon_data_url: icon,
            },
        ) {
            tracing::error!("reminder_show: 发送 popup-data 失败: {e}");
        }
    });

    Ok(())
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
    if let Some(win) = app.get_webview_window(POPUP_LABEL) {
        let _ = win.close();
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
    tracing::info!(
        task_id = %task_id,
        sub_task_id = ?sub_task_id,
        "reminder_show_snooze: 收到弹窗请求"
    );

    // 关闭旧 snooze 窗口（如果存在）
    if let Some(win) = app.get_webview_window(SNOOZE_POPUP_LABEL) {
        tracing::info!("reminder_show_snooze: 关闭旧 snooze 窗口");
        let _ = win.close();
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
                get_bottom_right_position(&app, SNOOZE_POPUP_WIDTH, SNOOZE_POPUP_HEIGHT)
            }
        }
    } else {
        // 兜底：主弹窗不存在时定位到屏幕右下角
        get_bottom_right_position(&app, SNOOZE_POPUP_WIDTH, SNOOZE_POPUP_HEIGHT)
    };
    tracing::info!(snooze_x, snooze_y, "reminder_show_snooze: snooze 窗口位置");

    // 创建新窗口：取消原生标题栏 + 透明背景 + 圆角（CSS）+ 置顶 + 不在任务栏显示
    let builder = WebviewWindowBuilder::new(
        &app,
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
    .shadow(false)
    .visible(false);

    let window = builder
        .build()
        .map_err(|e| {
            tracing::error!("reminder_show_snooze: 创建窗口失败: {e}");
            format!("创建稍后提醒窗口失败: {e}")
        })?;

    tracing::info!("reminder_show_snooze: 窗口创建成功，等待 300ms 后显示");

    // 延时显示窗口 + 发送数据（等 webview 就绪）
    let app_clone = app.clone();
    let tid = task_id.clone();
    let stid = sub_task_id.clone();
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
        tracing::info!("reminder_show_snooze: 显示窗口并发送数据");
        if let Err(e) = window.show() {
            tracing::error!("reminder_show_snooze: 显示窗口失败: {e}");
        }
        if let Err(e) = app_clone.emit_to(
            SNOOZE_POPUP_LABEL,
            "snooze:popup-data",
            SnoozePopupInput {
                task_id: tid,
                sub_task_id: stid,
            },
        ) {
            tracing::error!("reminder_show_snooze: 发送 popup-data 失败: {e}");
        }
    });

    Ok(())
}

/// v2.6.8 / 任务 41-22：关闭稍后提醒 + 主提醒两个窗口
///
/// 用户点击 snooze 弹窗的**预设选项**后调用此命令（设置完延迟后两个窗口都关）
#[tauri::command]
pub async fn reminder_dismiss_snooze(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(SNOOZE_POPUP_LABEL) {
        let _ = win.close();
    }
    if let Some(win) = app.get_webview_window(POPUP_LABEL) {
        let _ = win.close();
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
    if let Some(win) = app.get_webview_window(SNOOZE_POPUP_LABEL) {
        let _ = win.close();
    }
    Ok(())
}

/// v2.6.8 / 任务 41-22：稍后提醒弹窗接收的数据 payload
#[derive(serde::Serialize, Clone, Debug)]
pub struct SnoozePopupInput {
    pub task_id: String,
    pub sub_task_id: Option<String>,
}
