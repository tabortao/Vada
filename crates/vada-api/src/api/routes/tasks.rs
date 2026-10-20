//! v2.9.0：任务 CRUD handler
//!
//! 复用 [TaskService](vada_core::services::task_service::TaskService)。
//!
//! v2.9.1 重要变更：所有写操作（create / update / set_status / complete / reopen / delete）
//! 完成后**主动 emit** `task:updated` 事件，让主窗口 + 快捷录入窗口自动 invalidate
//! TanStack Query 并显示最新任务列表。
//!
//! 与 IPC 命令保持一致：Tauri 壳 `vada_lib::commands::task` 中的 `task_create` / `task_update` 等
//! 也会 emit 同一事件，App.tsx 监听后 invalidate `["task"]` / `["tasks"]` / `["dashboard"]`。
//!
//! emit 失败被 `let _ = ...` 吞掉（事件投递是 best-effort，不影响 API 响应）。

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use vada_core::db::models::task::{Task, TaskFilter, TaskInput, TaskReorderItem, TaskUpdate, TaskViewCounts};
use vada_core::services::task_service::TaskService;

#[derive(Debug, Deserialize, Default)]
pub struct ListQuery {
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub priority: Option<i32>,
    #[serde(default)]
    pub tag_id: Option<String>,
    /// v2.19.0：多标签筛选，逗号分隔（如 `?tag_ids=id1,id2`）。
    ///
    /// 优先于 `tag_id`。空字符串 / 解析后为空数组 → 视为不应用过滤。
    /// 用途：侧边栏点击一级标签 → 展开为 `[primary, ...child_ids]` 一次性过滤。
    #[serde(default)]
    pub tag_ids: Option<String>,
    #[serde(default)]
    pub search: Option<String>,
    #[serde(default)]
    pub inbox: Option<bool>,
    #[serde(default)]
    pub due_before: Option<String>,
    #[serde(default)]
    pub due_after: Option<String>,
    /// v2.18.0：true=仅垃圾桶任务（deleted_at IS NOT NULL）
    #[serde(default)]
    pub deleted: Option<bool>,
}

impl ListQuery {
    fn into_filter(self) -> TaskFilter {
        // v2.19.0：解析逗号分隔的 tag_ids 字符串 → Vec<String>；空数组视为 None
        let tag_ids = self.tag_ids.map(|s| {
            s.split(',')
                .map(|x| x.trim().to_string())
                .filter(|x| !x.is_empty())
                .collect::<Vec<String>>()
        }).filter(|v| !v.is_empty());
        TaskFilter {
            project_id: self.project_id,
            status: self.status,
            status_in: None,
            priority: self.priority,
            inbox: self.inbox,
            tag_id: self.tag_id,
            tag_ids,
            search: self.search,
            due_before: self.due_before,
            due_after: self.due_after,
            deleted: self.deleted,
        }
    }
}

pub async fn list(
    State(state): State<ApiState>,
    Query(q): Query<ListQuery>,
) -> Result<Json<Vec<Task>>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let items = svc.list(q.into_filter()).await?;
    Ok(Json(items))
}

pub async fn get(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.get(&id).await?;
    Ok(Json(t))
}

pub async fn create(
    State(state): State<ApiState>,
    ApiJson(input): ApiJson<TaskInput>,
) -> Result<(StatusCode, Json<Task>), ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.create(input).await?;
    // v2.9.1：emit 事件触发前端 UI 自动刷新
    let _ = state.sink.emit_json("task:updated", &t);
    Ok((StatusCode::CREATED, Json(t)))
}

pub async fn update(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    ApiJson(input): ApiJson<TaskUpdate>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.update(&id, input).await?;
    let _ = state.sink.emit_json("task:updated", &t);
    Ok(Json(t))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    svc.delete(&id).await?;
    // 删除也 emit（payload 携带任务 id 让前端 invalidate）
    let _ = state.sink.emit_json("task:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}

/// v2.18.0：永久删除任务（不可逆，从数据库物理删除）
///
/// `DELETE /api/v1/tasks/:id/purge` → 204 No Content
///
/// - 用于垃圾桶视图的"永久删除"按钮
/// - 调用前应由客户端弹确认对话框
/// - 区别于 `DELETE /api/v1/tasks/:id`（软删除，进垃圾桶可恢复）
pub async fn purge(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    svc.purge(&id).await?;
    let _ = state.sink.emit_json("task:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}

/// v2.18.0：恢复软删除任务（从垃圾桶还原到正常视图）
///
/// `POST /api/v1/tasks/:id/restore` → 200 OK + Task JSON
///
/// - 清空 `deleted_at`，任务回到原视图
/// - 若任务未被软删除，返回 400 Invalid
pub async fn restore(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.restore(&id).await?;
    let _ = state.sink.emit_json("task:updated", &t);
    Ok(Json(t))
}

/// v2.18.0：清空垃圾桶（永久删除所有软删除任务）
///
/// `DELETE /api/v1/tasks/trash` → 200 OK + `{ "deleted_count": N }`
///
/// - 用于垃圾桶视图的"清空垃圾桶"按钮
/// - 返回实际删除的任务数
pub async fn purge_all(State(state): State<ApiState>) -> Result<Json<u64>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let n = svc.purge_all().await?;
    let _ = state.sink.emit_json("task:updated", &());
    Ok(Json(n))
}

#[derive(Debug, Deserialize)]
pub struct StatusBody {
    pub status: String,
}

pub async fn set_status(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    ApiJson(body): ApiJson<StatusBody>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.set_status(&id, &body.status).await?;
    let _ = state.sink.emit_json("task:updated", &t);
    Ok(Json(t))
}

pub async fn complete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.complete(&id, true).await?;
    let _ = state.sink.emit_json("task:updated", &t);
    Ok(Json(t))
}

pub async fn reopen(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.complete(&id, false).await?;
    let _ = state.sink.emit_json("task:updated", &t);
    Ok(Json(t))
}

/// v2.16.0 T-3064：侧边栏 5 视图任务数量
///
/// `GET /api/v1/tasks/counts` → `{all, today, week, inbox, doing}`
///
/// 与 IPC `task_count_by_view` 复用 service::count_by_view。
pub async fn counts(State(state): State<ApiState>) -> Result<Json<TaskViewCounts>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let c = svc.count_by_view().await?;
    Ok(Json(c))
}

/// v2.20.0：批量重排任务（拖拽排序）
///
/// `POST /api/v1/tasks/reorder` → 200 OK
///
/// 请求体：`{ "items": [{ "id": "...", "sort_order": 0 }, ...] }`
///
/// - 前端拖拽后用 `computeTaskReorderItems` 计算整体重排序列
/// - service 在事务内逐条 UPDATE sort_order
/// - 仅同组内重排（前端 DndContext 限制）
/// - 完成后 emit `task:updated` 事件触发前端 invalidate
#[derive(Debug, Deserialize)]
pub struct ReorderBody {
    pub items: Vec<TaskReorderItem>,
}

pub async fn reorder(
    State(state): State<ApiState>,
    ApiJson(body): ApiJson<ReorderBody>,
) -> Result<StatusCode, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    svc.reorder(body.items).await?;
    let _ = state.sink.emit_json("task:updated", &());
    Ok(StatusCode::OK)
}
