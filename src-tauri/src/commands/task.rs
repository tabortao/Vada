//! 任务 IPC 命令（SeaORM 异步）
//!
//! v2.7.8 / T-1100 关键变更：
//! - **`task_create` / `task_update` 现在 emit `task:updated` 事件**
//!   - 之前只有 `task_complete` / `task_set_status` 触发事件
//!   - 现在所有任务变动都触发，主窗口 + 快捷录入窗口都能即时刷新
//!   - 快捷录入窗口创建任务后立即关闭，主窗口通过事件感知并失效 TanStack Query

use tauri::{Emitter, State};

use crate::db::models::task::{Task, TaskFilter, TaskInput, TaskUpdate, TaskViewCounts};
use crate::services::task_service::TaskService;
use crate::utils::error::CmdResult;
use crate::AppState;

fn service(state: &State<'_, AppState>) -> TaskService {
    TaskService::new(state.sea.clone())
}

#[tauri::command]
pub async fn task_list(
    state: State<'_, AppState>,
    filter: Option<TaskFilter>,
) -> CmdResult<Vec<Task>> {
    service(&state).list(filter.unwrap_or_default()).await
}

#[tauri::command]
pub async fn task_get(state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    service(&state).get(&id).await
}

/// v2.7.8：创建任务后 emit `task:updated` 事件
///
/// 之前只有 `task_complete` / `task_set_status` 触发事件，QuickAddWindow 创建任务后
/// 主窗口需要等待 TanStack Query 的 staleTime 过期才能看到新任务（用户反馈"等半天才出来"）。
/// 现在所有变动（创建/更新/完成/状态）都触发事件，App.tsx 监听并 invalidate queries。
#[tauri::command]
pub async fn task_create(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    input: TaskInput,
) -> CmdResult<Task> {
    let task = service(&state).create(input).await?;
    let _ = app.emit("task:updated", &task);
    Ok(task)
}

/// v2.7.8：更新任务后 emit `task:updated` 事件
///
/// 与 task_create 对应：所有任务字段更新都触发事件。
/// AI 后台处理完任务后调 task_update → 主窗口立即刷新。
#[tauri::command]
pub async fn task_update(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    input: TaskUpdate,
) -> CmdResult<Task> {
    let task = service(&state).update(&id, input).await?;
    let _ = app.emit("task:updated", &task);
    Ok(task)
}

#[tauri::command]
pub async fn task_complete(app: tauri::AppHandle, state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    let task = service(&state).complete(&id, true).await?;
    // 通知前端刷新任务列表（提醒弹窗完成时主窗口需要感知）
    let _ = app.emit("task:updated", &task);
    Ok(task)
}

#[tauri::command]
pub async fn task_reopen(state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    service(&state).complete(&id, false).await
}

/// 设置任务状态（todo / doing / done / cancelled）
/// 用于下拉选择 / 看板拖拽
#[tauri::command]
pub async fn task_set_status(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    status: String,
) -> CmdResult<Task> {
    let task = service(&state).set_status(&id, &status).await?;
    let _ = app.emit("task:updated", &task);
    Ok(task)
}

#[tauri::command]
pub async fn task_delete(state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id).await
}

#[tauri::command]
pub async fn task_move(
    state: State<'_, AppState>,
    id: String,
    project_id: Option<String>,
) -> CmdResult<Task> {
    service(&state).move_to_project(&id, project_id).await
}

/// v2.16.0 T-3064：侧边栏 5 视图任务数量
///
/// 返回 `{all, today, week, inbox, doing}` 5 个数字，
/// 供 TasksSecondaryPanel 显示数量徽章。
///
/// 5 个查询合并在 service 层一次完成（避免 5 次 IPC 往返）。
#[tauri::command]
pub async fn task_count_by_view(state: State<'_, AppState>) -> CmdResult<TaskViewCounts> {
    service(&state).count_by_view().await
}
