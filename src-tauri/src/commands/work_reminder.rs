//! 上下班作息提醒 IPC 命令（v2.31.0 / T-3125）
//!
//! 命令：`work_reminder_preview`（预览当前时段卡片）、`work_reminder_popup_data`
//! （前端 mount 后主动拉取，消除事件时序竞态）、`work_reminder_dismiss`（关闭并等待销毁）。
//!
//! 窗口：350×180 逻辑像素、无边框 + 透明背景、主屏「水平居中 + 垂直 12%」、置顶、
//! 不进任务栏；圆角由前端 CSS 控制，`visible(false)` 后由 main.tsx mount 后统一 show。
//! 数据送达与 `commands::reminder` 一致：先写 payload 缓存供前端拉取，事件仅作兜底。

use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::services::work_reminder_service::{
    collect_stats, parse_hhmm, WorkReminderKind, WorkReminderPayload,
};
use crate::utils::id::now_iso;
use crate::AppState;
/// 窗口 label（与前端 `WebviewUrl::App("work-reminder")` 对应）
const WINDOW_LABEL: &str = "work-reminder";
/// 弹窗宽度（逻辑像素，v2.32.2 起统一为 350）
const POPUP_WIDTH: f64 = 350.0;
/// 弹窗高度（逻辑像素，v2.32.2 起统一为 180）
const POPUP_HEIGHT: f64 = 180.0;
/// 垂直位置比例：主屏高度的 12%（"中间偏上"）
const TOP_RATIO: f64 = 0.12;

/// 弹窗待取数据 + 窗口创建锁
#[derive(Default)]
pub struct WorkReminderPayloads {
    payload: Mutex<Option<WorkReminderPayload>>,
    lock: tokio::sync::Mutex<()>,
}

/// 设置页「预览效果」：按当前时刻展示对应阶段的卡片
///
/// 预览**不写** `work_reminder_last_fired`，也不受开关状态限制，方便先看效果再启用。
#[tauri::command]
pub async fn work_reminder_preview(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    // 1. 读设置决定预览类型（读失败时用默认作息时间兜底）
    let settings = state.settings.get().await.unwrap_or_default();
    let now = chrono::Local::now();
    let kind = pick_preview_kind(
        now,
        &settings.work_lunch_time,
        &settings.work_afternoon_time,
        &settings.work_end_time,
    );

    // 2. 汇总今日统计 + 弹窗
    let stats = collect_stats(state.sea.clone()).await;
    show_work_reminder(
        &app,
        WorkReminderPayload {
            kind: kind.as_str().to_string(),
            fired_at: now_iso(),
            stats,
            auto_close_seconds: settings.work_reminder_auto_close_seconds.clamp(3, 60),
        },
    )
    .await
}

/// 预览选卡：未到午休 → 早安；未到下午上班 → 午休；未到下班 → 下午上班；之后 → 下班
fn pick_preview_kind(
    now: chrono::DateTime<chrono::Local>,
    lunch: &str,
    afternoon: &str,
    end: &str,
) -> WorkReminderKind {
    use chrono::Timelike;
    let now_minutes = now.hour() * 60 + now.minute();
    let to_minutes =
        |raw: &str, fallback: u32| parse_hhmm(raw).map(|(h, m)| h * 60 + m).unwrap_or(fallback);
    if now_minutes < to_minutes(lunch, 11 * 60 + 30) {
        WorkReminderKind::Morning
    } else if now_minutes < to_minutes(afternoon, 14 * 60 + 5) {
        WorkReminderKind::Lunch
    } else if now_minutes < to_minutes(end, 18 * 60) {
        WorkReminderKind::Afternoon
    } else {
        WorkReminderKind::Evening
    }
}

/// 前端 mount 后主动拉取弹窗数据
#[tauri::command]
pub fn work_reminder_popup_data(
    state: State<'_, WorkReminderPayloads>,
) -> Option<WorkReminderPayload> {
    state.payload.lock().ok().and_then(|p| p.clone())
}

/// 关闭弹窗（等待窗口真正销毁，便于随后重建）
#[tauri::command]
pub async fn work_reminder_dismiss(app: AppHandle) -> Result<(), String> {
    let popup_state = app.state::<WorkReminderPayloads>();
    let _guard = popup_state.lock.lock().await;
    if let Some(win) = app.get_webview_window(WINDOW_LABEL) {
        let _ = win.close();
        for _ in 0..40 {
            tokio::time::sleep(std::time::Duration::from_millis(25)).await;
            if app.get_webview_window(WINDOW_LABEL).is_none() {
                break;
            }
        }
    }
    if let Ok(mut pending) = popup_state.payload.lock() {
        *pending = None;
    }
    Ok(())
}

/// 创建 / 复用作息提醒弹窗（供预览与后台轮询共用）
pub(crate) async fn show_work_reminder(
    app: &AppHandle,
    payload: WorkReminderPayload,
) -> Result<(), String> {
    tracing::info!(kind = %payload.kind, "show_work_reminder: 收到弹窗请求");

    let popup_state = app.state::<WorkReminderPayloads>();
    let _guard = popup_state.lock.lock().await;

    // 1. 先存数据（前端拉取兜底，消除事件时序竞态）
    {
        let mut pending = popup_state
            .payload
            .lock()
            .map_err(|_| "作息提醒数据锁异常".to_string())?;
        *pending = Some(payload.clone());
    }

    // 2. 已存在窗口 → 复用（更新数据 + 置顶）
    if let Some(win) = app.get_webview_window(WINDOW_LABEL) {
        tracing::info!("show_work_reminder: 复用已存在的作息提醒窗口");
        let _ = win.emit("work-reminder:popup-data", payload);
        // v2.42.0：通知弹窗不抢焦点（避免打断用户正在进行的输入）
        let _ = win.show();
        return Ok(());
    }

    // 3. 创建新窗口，best-effort emit（页面已 ready 时立即刷新，否则由前端拉取兜底）
    let window = create_popup_window(app).await.map_err(|e| {
        tracing::error!("show_work_reminder: {e}");
        e
    })?;
    let _ = window.emit("work-reminder:popup-data", payload);

    Ok(())
}

/// 创建作息提醒窗口；同 label 仍在销毁中时自动重试（最多 5 次，间隔 100ms）
async fn create_popup_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    let (x, y) = get_top_center_position(app, POPUP_WIDTH);
    tracing::info!(x, y, "show_work_reminder: 窗口位置");

    let mut last_error = String::new();
    for attempt in 0..5 {
        let built =
            WebviewWindowBuilder::new(app, WINDOW_LABEL, WebviewUrl::App("work-reminder".into()))
                .title("作息提醒")
                .inner_size(POPUP_WIDTH, POPUP_HEIGHT)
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
                .build();
        match built {
            Ok(window) => return Ok(window),
            Err(e) => {
                last_error = e.to_string();
                tracing::warn!(attempt, "创建作息提醒窗口失败，100ms 后重试: {e}");
                tokio::time::sleep(std::time::Duration::from_millis(100)).await;
            }
        }
    }
    Err(format!("创建作息提醒窗口失败: {last_error}"))
}

/// 计算主显示器「水平居中 + 垂直 12%」位置（逻辑像素，避免高 DPI 下二次换算）
fn get_top_center_position(app: &AppHandle, width: f64) -> (f64, f64) {
    let Some(monitor) = app.primary_monitor().ok().flatten() else {
        // 兜底：假设 1920×1080 主屏
        return ((1920.0 - width) / 2.0, 1080.0 * TOP_RATIO);
    };
    let scale = monitor.scale_factor();
    let size = monitor.size();
    let pos = monitor.position();
    let logical_w = size.width as f64 / scale;
    let logical_h = size.height as f64 / scale;
    let x = pos.x as f64 / scale + (logical_w - width) / 2.0;
    let y = pos.y as f64 / scale + logical_h * TOP_RATIO;
    (x.max(0.0), y.max(0.0))
}
