//! v2.9.0：任务 CRUD handler
//!
//! 复用 [TaskService](crate::services::task_service::TaskService)。
//!
//! v2.9.1 重要变更：所有写操作（create / update / set_status / complete / reopen / delete）
//! 完成后**主动 emit** `task:updated` 事件，让主窗口 + 快捷录入窗口自动 invalidate
//! TanStack Query 并显示最新任务列表。
//!
//! 与 IPC 命令保持一致：[`crate::commands::task`] 中的 `task_create` / `task_update` 等
//! 也会 emit 同一事件，App.tsx 监听后 invalidate `["task"]` / `["tasks"]` / `["dashboard"]`。
//!
//! emit 失败被 `let _ = ...` 吞掉（事件投递是 best-effort，不影响 API 响应）。

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;
use tauri::Emitter;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use crate::db::models::task::{Task, TaskFilter, TaskInput, TaskUpdate, TaskViewCounts};
use crate::services::task_service::TaskService;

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
    #[serde(default)]
    pub search: Option<String>,
    #[serde(default)]
    pub inbox: Option<bool>,
    #[serde(default)]
    pub due_before: Option<String>,
    #[serde(default)]
    pub due_after: Option<String>,
}

impl ListQuery {
    fn into_filter(self) -> TaskFilter {
        TaskFilter {
            project_id: self.project_id,
            status: self.status,
            status_in: None,
            priority: self.priority,
            inbox: self.inbox,
            tag_id: self.tag_id,
            search: self.search,
            due_before: self.due_before,
            due_after: self.due_after,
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
    let _ = state.app.emit("task:updated", &t);
    Ok((StatusCode::CREATED, Json(t)))
}

pub async fn update(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    ApiJson(input): ApiJson<TaskUpdate>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.update(&id, input).await?;
    let _ = state.app.emit("task:updated", &t);
    Ok(Json(t))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    svc.delete(&id).await?;
    // 删除也 emit（payload 携带任务 id 让前端 invalidate）
    let _ = state.app.emit("task:updated", &id);
    Ok(StatusCode::NO_CONTENT)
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
    let _ = state.app.emit("task:updated", &t);
    Ok(Json(t))
}

pub async fn complete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.complete(&id, true).await?;
    let _ = state.app.emit("task:updated", &t);
    Ok(Json(t))
}

pub async fn reopen(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(state.sea.clone());
    let t = svc.complete(&id, false).await?;
    let _ = state.app.emit("task:updated", &t);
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
