//! v2.7.6 / T-1100 重构：快捷录入窗口命令
//!
//! ## 命令清单
//!
//! ### 父窗口（主输入窗口）
//! - `quick_add_show` — 创建/聚焦快捷录入子窗口（初始 600×120，高度由内容自适应）
//! - `quick_add_hide` — 关闭父窗口
//! - `quick_add_save_position` — 拖动时持久化窗口位置
//! - `quick_add_set_height` — 动态调整父窗口高度（textarea 内容 → 窗口高度）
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

use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::AppState;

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
// 测试
// =====================================================================

#[cfg(test)]
mod tests {
    //! v2.7.6 / T-1100 重构：单元测试
    //!
    //! 主要测常量、label；命令本身的 Tauri AppHandle 集成通过手动 e2e 验证。
    //!
    //! v2.7.6 移除：picker 状态/尺寸相关测试（picker 改为前端内联下拉）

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
}
