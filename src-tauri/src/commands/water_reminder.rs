//! 喝水 / 站立提醒 IPC 命令（v2.32.0 / T-3126）
//!
//! 命令：`water_reminder_preview`（预览喝水 / 站立卡片）、`water_reminder_popup_data`
//! （前端 mount 后主动拉取）、`water_reminder_dismiss`（关闭并等待销毁）、
//! `water_log_add`（记录一次饮水）、`water_summary_today` / `water_summary_recent`（统计）。
//!
//! 窗口：350×180（与作息提醒卡片完全一致）、无边框 + 透明背景、**主屏右下角**、
//! 右侧留 16px 边距、**底部紧邻 Windows 任务栏**（按工作区 work_area 计算，不额外留白）、
//! 置顶、不进任务栏、不抢焦点；`visible(false)` 后由 main.tsx 统一 show。

use std::sync::Mutex;

use sea_orm::DatabaseConnection;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::db::models::settings::Settings;
use crate::db::models::water_log::{WaterDailyTotal, WaterReminderPayload, WaterTodaySummary};
use crate::services::water_reminder_service as svc;
use crate::utils::error::CmdResult;
use crate::utils::id::now_iso;
use crate::AppState;

/// 窗口 label（与前端 `WebviewUrl::App("water-reminder")` 对应）
const WINDOW_LABEL: &str = "water-reminder";
/// 弹窗宽度（与作息卡片一致，v2.32.2 起 350）
const POPUP_WIDTH: f64 = 350.0;
/// 弹窗高度（与作息卡片一致，v2.32.2 起 180）
const POPUP_HEIGHT: f64 = 180.0;
/// 距屏幕右侧边缘的边距（逻辑像素）
const EDGE_MARGIN: f64 = 16.0;
/// 任务栏高度兜底（逻辑像素）：仅在拿不到显示器工作区时使用
const TASKBAR_HEIGHT: f64 = 48.0;

/// 弹窗待取数据 + 窗口创建锁
#[derive(Default)]
pub struct WaterReminderPayloads {
    payload: Mutex<Option<WaterReminderPayload>>,
    lock: tokio::sync::Mutex<()>,
}

/// 设置页预览：`kind = "stand"` 预览站立卡片，其余按喝水
///
/// 预览不写 `last_fired` / `water_stand_for_log_id`，也不记饮水日志。
#[tauri::command]
pub async fn water_reminder_preview(
    app: AppHandle,
    state: State<'_, AppState>,
    kind: Option<String>,
) -> Result<(), String> {
    let settings = state.settings.get().await.unwrap_or_default();
    let kind = match kind.as_deref() {
        Some("stand") => "stand",
        _ => "drink",
    };
    let payload = build_payload(state.sea.as_ref(), &settings, kind)
        .await
        .map_err(|e| e.to_string())?;
    show_water_reminder(&app, payload).await
}

/// 构造弹窗数据（站立取最新一杯水量，喝水取设置里的单次水量）
async fn build_payload(
    db: &DatabaseConnection,
    settings: &Settings,
    kind: &str,
) -> CmdResult<WaterReminderPayload> {
    let summary = svc::summary_today(db).await?;
    let amount_ml = if kind == "stand" {
        svc::latest_today_log(db)
            .await?
            .map(|log| log.amount_ml)
            .unwrap_or(settings.water_cup_ml)
    } else {
        settings.water_cup_ml
    };
    Ok(WaterReminderPayload {
        kind: kind.to_string(),
        fired_at: now_iso(),
        amount_ml,
        today_total_ml: summary.total_ml,
        today_cups: summary.cups,
        stand_delay_minutes: settings.water_stand_delay_minutes,
        auto_close_seconds: if kind == "stand" {
            settings.water_stand_auto_close_seconds
        } else {
            settings.water_reminder_auto_close_seconds
        }
        .clamp(3, 60),
    })
}

/// 前端 mount 后主动拉取弹窗数据
#[tauri::command]
pub fn water_reminder_popup_data(
    state: State<'_, WaterReminderPayloads>,
) -> Option<WaterReminderPayload> {
    state.payload.lock().ok().and_then(|p| p.clone())
}

/// 关闭弹窗（等待窗口真正销毁，便于随后重建）
#[tauri::command]
pub async fn water_reminder_dismiss(app: AppHandle) -> Result<(), String> {
    let popup_state = app.state::<WaterReminderPayloads>();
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

/// 记录一次饮水并返回今日汇总
#[tauri::command]
pub async fn water_log_add(
    app: AppHandle,
    state: State<'_, AppState>,
    amount_ml: i32,
) -> Result<WaterTodaySummary, String> {
    if !(1..=2000).contains(&amount_ml) {
        return Err(format!("饮水量需在 1–2000ml 之间，收到 {amount_ml}"));
    }
    svc::add_log(state.sea.as_ref(), amount_ml)
        .await
        .map_err(|e| {
            tracing::error!(amount_ml, "写入饮水记录失败: {e}");
            e.to_string()
        })?;
    let summary = svc::summary_today(state.sea.as_ref())
        .await
        .map_err(|e| {
            tracing::error!("读取今日饮水汇总失败: {e}");
            e.to_string()
        })?;
    // 通知主窗口失效 water-today / water-recent 查询
    let _ = app.emit("water:logged", ());
    Ok(summary)
}

/// 今日饮水汇总
#[tauri::command]
pub async fn water_summary_today(state: State<'_, AppState>) -> Result<WaterTodaySummary, String> {
    svc::summary_today(state.sea.as_ref())
        .await
        .map_err(|e| e.to_string())
}

/// 最近 N 天每日累计（1–31，默认 7）
#[tauri::command]
pub async fn water_summary_recent(
    state: State<'_, AppState>,
    days: Option<u32>,
) -> Result<Vec<WaterDailyTotal>, String> {
    svc::summary_recent(state.sea.as_ref(), days.unwrap_or(7))
        .await
        .map_err(|e| e.to_string())
}

/// 创建 / 复用喝水提醒弹窗（供预览与后台轮询共用）
pub(crate) async fn show_water_reminder(
    app: &AppHandle,
    payload: WaterReminderPayload,
) -> Result<(), String> {
    tracing::info!(kind = %payload.kind, "show_water_reminder: 收到弹窗请求");

    let popup_state = app.state::<WaterReminderPayloads>();
    let _guard = popup_state.lock.lock().await;

    // 1. 先存数据（前端拉取兜底，消除事件时序竞态）
    {
        let mut pending = popup_state
            .payload
            .lock()
            .map_err(|_| "水提醒数据锁异常".to_string())?;
        *pending = Some(payload.clone());
    }

    // 2. 已存在窗口 → 复用（更新数据 + 置顶，不抢焦点）
    if let Some(win) = app.get_webview_window(WINDOW_LABEL) {
        tracing::info!("show_water_reminder: 复用已存在的水提醒窗口");
        let _ = win.emit("water-reminder:popup-data", payload);
        let _ = win.show();
        return Ok(());
    }

    // 3. 创建新窗口，best-effort emit（页面 ready 时立即刷新，否则由前端拉取兜底）
    let window = create_popup_window(app).await.map_err(|e| {
        tracing::error!("show_water_reminder: {e}");
        e
    })?;
    let _ = window.emit("water-reminder:popup-data", payload);

    Ok(())
}

/// 创建水提醒窗口；同 label 仍在销毁中时自动重试（最多 5 次，间隔 100ms）
async fn create_popup_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    let (x, y) = get_bottom_right_position(app, POPUP_WIDTH, POPUP_HEIGHT);
    tracing::info!(x, y, "show_water_reminder: 窗口位置");

    let mut last_error = String::new();
    for attempt in 0..5 {
        let built =
            WebviewWindowBuilder::new(app, WINDOW_LABEL, WebviewUrl::App("water-reminder".into()))
                .title("喝水提醒")
                .inner_size(POPUP_WIDTH, POPUP_HEIGHT)
                .position(x, y)
                .resizable(false)
                .decorations(false)
                .transparent(true)
                .always_on_top(true)
                .skip_taskbar(true)
                // v2.42.0：通知弹窗彻底不激活（Windows: WS_EX_NOACTIVATE）
                .focused(false)
                .focusable(false)
                .shadow(false)
                .visible(false)
                .build();
        match built {
            Ok(window) => return Ok(window),
            Err(e) => {
                last_error = e.to_string();
                tracing::warn!(attempt, "创建水提醒窗口失败，100ms 后重试: {e}");
                tokio::time::sleep(std::time::Duration::from_millis(100)).await;
            }
        }
    }
    Err(format!("创建水提醒窗口失败: {last_error}"))
}

/// 计算主显示器「工作区」右下角位置（逻辑像素）
///
/// 使用 `Monitor::work_area()`（已扣除任务栏 / 停靠栏占据的区域）：
/// - 右侧：距工作区右边 16px（`EDGE_MARGIN`）
/// - 底部：卡片底边与工作区底边（即任务栏上沿）**零间隙贴合**
///
/// 相比硬编码 `TASKBAR_HEIGHT`，work_area 能正确适配任务栏位置（上/下/左/右）、
/// 自动隐藏、以及高 DPI 缩放，避免弹窗与任务栏之间出现多余空隙。
/// 仅在拿不到显示器信息时退回 1920×1080 + 48px 任务栏兜底。
fn get_bottom_right_position(app: &AppHandle, width: f64, height: f64) -> (f64, f64) {
    let Some(monitor) = app.primary_monitor().ok().flatten() else {
        // 兜底：假设 1920×1080 主屏 + 48px 任务栏
        return (
            1920.0 - width - EDGE_MARGIN,
            1080.0 - height - TASKBAR_HEIGHT,
        );
    };
    let scale = monitor.scale_factor();
    let work = monitor.work_area();
    let logical_x = work.position.x as f64 / scale;
    let logical_y = work.position.y as f64 / scale;
    let logical_w = work.size.width as f64 / scale;
    let logical_h = work.size.height as f64 / scale;
    let x = logical_x + logical_w - width - EDGE_MARGIN;
    // 底部零间隙：work_area 底边就是任务栏上沿
    let y = logical_y + logical_h - height;
    (x.max(0.0), y.max(0.0))
}
