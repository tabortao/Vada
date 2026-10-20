//! 任务 IPC 命令（SeaORM 异步）
//!
//! v2.7.8 / T-1100 关键变更：
//! - **`task_create` / `task_update` 现在 emit `task:updated` 事件**
//!   - 之前只有 `task_complete` / `task_set_status` 触发事件
//!   - 现在所有任务变动都触发，主窗口 + 快捷录入窗口都能即时刷新
//!   - 快捷录入窗口创建任务后立即关闭，主窗口通过事件感知并失效 TanStack Query

use tauri::{Emitter, State};

use vada_core::db::models::task::{Task, TaskFilter, TaskInput, TaskReorderItem, TaskUpdate, TaskViewCounts};
use vada_core::services::task_service::TaskService;
use vada_core::utils::error::CmdResult;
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

/// v2.18.0：删除任务（现为软删除，进入垃圾桶，可恢复）
///
/// - 旧行为：物理 DELETE（不可恢复）
/// - 新行为：UPDATE 设置 `deleted_at = now`（任务进入垃圾桶）
/// - 调用方无需改代码：返回成功语义不变
/// - 永久删除用 [`task_purge`]；恢复用 [`task_restore`]
#[tauri::command]
pub async fn task_delete(app: tauri::AppHandle, state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).delete(&id).await?;
    let _ = app.emit("task:updated", &id);
    Ok(())
}

/// v2.18.0：永久删除任务（不可逆，从数据库物理删除）
///
/// - 用于垃圾桶视图的"永久删除"按钮
/// - 调用前应由 UI 弹确认对话框（IPC 层不强制确认）
/// - 关联的 task_tags 通过外键 CASCADE 自动清理
#[tauri::command]
pub async fn task_purge(app: tauri::AppHandle, state: State<'_, AppState>, id: String) -> CmdResult<()> {
    service(&state).purge(&id).await?;
    let _ = app.emit("task:updated", &id);
    Ok(())
}

/// v2.18.0：恢复软删除任务（从垃圾桶还原到正常视图）
///
/// - 清空 `deleted_at`，任务回到原视图
/// - 若任务未被软删除，返回 `AppError::Invalid`
/// - 返回恢复后的最新任务 DTO
#[tauri::command]
pub async fn task_restore(app: tauri::AppHandle, state: State<'_, AppState>, id: String) -> CmdResult<Task> {
    let task = service(&state).restore(&id).await?;
    let _ = app.emit("task:updated", &task);
    Ok(task)
}

/// v2.18.0：清空垃圾桶（永久删除所有软删除任务）
///
/// - 用于垃圾桶视图的"清空垃圾桶"按钮
/// - 返回实际删除的任务数
/// - 调用前应由 UI 弹确认对话框
#[tauri::command]
pub async fn task_purge_all(app: tauri::AppHandle, state: State<'_, AppState>) -> CmdResult<u64> {
    let n = service(&state).purge_all().await?;
    // emit 一个空 payload 触发前端 invalidate
    let _ = app.emit("task:updated", &());
    Ok(n)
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

/// v2.20.0：批量重排任务（拖拽排序）
///
/// - 前端拖拽后用 `computeTaskReorderItems` 计算整体重排序列
/// - service 在事务内逐条 UPDATE sort_order
/// - 仅同组内重排（前端 DndContext 限制）
/// - 完成后 emit `task:updated` 事件触发前端 invalidate
#[tauri::command]
pub async fn task_reorder(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    items: Vec<TaskReorderItem>,
) -> CmdResult<()> {
    service(&state).reorder(items).await?;
    // emit 一个空 payload 触发前端 invalidate（与 task_purge_all 一致）
    let _ = app.emit("task:updated", &());
    Ok(())
}
