//! v2.9.0：子任务 handler
//!
//! 复用 [SubTaskService](vada_core::services::sub_task_service::SubTaskService)。
//! 路由设计：
//! - `GET  /api/v1/tasks/:task_id/sub-tasks` — 列出某任务的所有子任务
//! - `POST /api/v1/tasks/:task_id/sub-tasks` — 在某任务下创建子任务
//! - `PATCH /api/v1/sub-tasks/:id`           — 更新子任务（标题 / 排序）
//! - `POST /api/v1/sub-tasks/:id/toggle`    — 切换完成状态
//! - `DELETE /api/v1/sub-tasks/:id`         — 删除
//!
//! v2.9.1：所有写操作同时 emit `sub_task:updated`（让子任务面板刷新）
//! 和 `task:updated`（让父任务的 UI 计数 / 进度刷新）。

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use vada_core::db::models::sub_task::{SubTask, SubTaskInput, SubTaskUpdate};
use vada_core::services::sub_task_service::SubTaskService;

pub async fn list(
    State(state): State<ApiState>,
    Path(task_id): Path<String>,
) -> Result<Json<Vec<SubTask>>, ApiError> {
    let svc = SubTaskService::new(state.sea.clone());
    let items = svc.list(&task_id).await?;
    Ok(Json(items))
}

#[derive(Debug, Deserialize)]
pub struct CreateBody {
    pub title: String,
}

pub async fn create(
    State(state): State<ApiState>,
    Path(task_id): Path<String>,
    ApiJson(body): ApiJson<CreateBody>,
) -> Result<(StatusCode, Json<SubTask>), ApiError> {
    let svc = SubTaskService::new(state.sea.clone());
    let input = SubTaskInput {
        task_id,
        title: body.title,
    };
    let t = svc.create(input).await?;
    let _ = state.sink.emit_json("sub_task:updated", &t);
    let _ = state.sink.emit_json("task:updated", &t.task_id);
    Ok((StatusCode::CREATED, Json(t)))
}

pub async fn update(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    ApiJson(input): ApiJson<SubTaskUpdate>,
) -> Result<Json<SubTask>, ApiError> {
    let svc = SubTaskService::new(state.sea.clone());
    let t = svc.update(&id, input).await?;
    let _ = state.sink.emit_json("sub_task:updated", &t);
    let _ = state.sink.emit_json("task:updated", &t.task_id);
    Ok(Json(t))
}

pub async fn toggle_complete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<SubTask>, ApiError> {
    let svc = SubTaskService::new(state.sea.clone());
    let t = svc.toggle_complete(&id).await?;
    let _ = state.sink.emit_json("sub_task:updated", &t);
    let _ = state.sink.emit_json("task:updated", &t.task_id);
    Ok(Json(t))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let svc = SubTaskService::new(state.sea.clone());
    svc.delete(&id).await?;
    let _ = state.sink.emit_json("sub_task:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}
