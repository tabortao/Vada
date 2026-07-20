//! v2.9.0：项目 CRUD handler
//!
//! 复用 [ProjectService](crate::services::project_service::ProjectService)，
//! 不重写业务逻辑。
//!
//! v2.9.1：所有写操作 emit `project:updated` 事件触发前端 UI 自动刷新。

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;
use tauri::Emitter;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use crate::db::models::project::{Project, ProjectInput};
use crate::services::project_service::ProjectService;

#[derive(Debug, Deserialize, Default)]
pub struct ListQuery {
    #[serde(default)]
    pub include_archived: Option<bool>,
    #[serde(default)]
    pub search: Option<String>,
}

pub async fn list(
    State(state): State<ApiState>,
    Query(q): Query<ListQuery>,
) -> Result<Json<Vec<Project>>, ApiError> {
    let svc = ProjectService::new(state.sea.clone());
    let items = svc
        .list(q.include_archived.unwrap_or(false), q.search.as_deref())
        .await?;
    Ok(Json(items))
}

pub async fn get(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Project>, ApiError> {
    let svc = ProjectService::new(state.sea.clone());
    let p = svc.get(&id).await?;
    Ok(Json(p))
}

pub async fn create(
    State(state): State<ApiState>,
    ApiJson(input): ApiJson<ProjectInput>,
) -> Result<(StatusCode, Json<Project>), ApiError> {
    let svc = ProjectService::new(state.sea.clone());
    let p = svc.create(input, &state.data_dir).await?;
    let _ = state.app.emit("project:updated", &p);
    Ok((StatusCode::CREATED, Json(p)))
}

pub async fn update(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    ApiJson(input): ApiJson<ProjectInput>,
) -> Result<Json<Project>, ApiError> {
    let svc = ProjectService::new(state.sea.clone());
    let p = svc.update(&id, input).await?;
    let _ = state.app.emit("project:updated", &p);
    Ok(Json(p))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let svc = ProjectService::new(state.sea.clone());
    svc.delete(&id, false).await?;
    let _ = state.app.emit("project:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}

pub async fn archive(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Project>, ApiError> {
    let svc = ProjectService::new(state.sea.clone());
    let p = svc.archive(&id, true).await?;
    let _ = state.app.emit("project:updated", &p);
    Ok(Json(p))
}

pub async fn unarchive(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<Json<Project>, ApiError> {
    let svc = ProjectService::new(state.sea.clone());
    let p = svc.archive(&id, false).await?;
    let _ = state.app.emit("project:updated", &p);
    Ok(Json(p))
}
