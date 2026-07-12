//! 任务提醒 IPC 命令
//!
//! - reminder_set / reminder_get / reminder_remove：CRUD
//! - reminder_show：创建提醒弹出窗口（右下角）
//! - reminder_snooze：稍后提醒
//! - reminder_dismiss：关闭提醒窗口

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

use crate::db::models::reminder::{DueReminder, ReminderInput, ReminderSnoozeInput, TaskReminder};
use crate::services::reminder_service::ReminderService;
use crate::utils::error::CmdResult;
use crate::AppState;

const POPUP_LABEL: &str = "reminder-popup";
const POPUP_WIDTH: f64 = 380.0;
const POPUP_HEIGHT: f64 = 220.0;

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

/// 弹出提醒窗口（桌面右下角）
///
/// 创建 Tauri 子窗口（无标题栏、置顶、不在任务栏显示），
/// 定位到屏幕右下角，延时 300ms 后通过事件推送任务数据到子窗口。
#[tauri::command]
pub async fn reminder_show(
    app: AppHandle,
    task_id: String,
    task_title: String,
) -> Result<(), String> {
    // 关闭旧窗口（如果存在）
    if let Some(win) = app.get_webview_window(POPUP_LABEL) {
        let _ = win.close();
    }

    // 计算右下角位置
    let (x, y) = get_bottom_right_position(&app, POPUP_WIDTH, POPUP_HEIGHT);

    // 创建新窗口
    let builder = WebviewWindowBuilder::new(&app, POPUP_LABEL, WebviewUrl::App("reminder-popup".into()))
        .title("任务提醒")
        .inner_size(POPUP_WIDTH, POPUP_HEIGHT)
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
        .map_err(|e| format!("创建提醒窗口失败: {e}"))?;

    // 延时显示窗口 + 发送数据（等 webview 就绪）
    let app_clone = app.clone();
    let now = crate::utils::id::now_iso();
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
        let _ = window.show();
        let _ = app_clone.emit_to(
            POPUP_LABEL,
            "reminder:popup-data",
            DueReminder {
                task_id,
                task_title,
                remind_at: now,
                sub_task_id: None,
                sub_task_title: None,
            },
        );
    });

    Ok(())
}

/// 计算桌面右下角窗口位置（留 16px 边距）
fn get_bottom_right_position(app: &AppHandle, width: f64, height: f64) -> (f64, f64) {
    if let Some(monitor) = app.primary_monitor().ok().flatten() {
        let size = monitor.size();
        let pos = monitor.position();
        let scale = monitor.scale_factor();
        let x = pos.x as f64 + (size.width as f64 / scale) - width - 16.0;
        let y = pos.y as f64 + (size.height as f64 / scale) - height - 16.0;
        (x.max(0.0), y.max(0.0))
    } else {
        // 兜底：假设 1920x1080
        (1920.0 - width - 16.0, 1080.0 - height - 16.0)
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