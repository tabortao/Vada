//! v2.9.0：标签 CRUD handler
//!
//! 复用 [TagService](crate::services::tag_service::TagService)。
//!
//! v2.9.1：所有写操作 emit `tag:updated` 事件触发前端 UI 自动刷新。

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use tauri::Emitter;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use crate::db::models::tag::{Tag, TagInput, TagUpdate};
use crate::services::tag_service::TagService;

pub async fn list(State(state): State<ApiState>) -> Result<Json<Vec<Tag>>, ApiError> {
    let svc = TagService::new(state.sea.clone());
    let items = svc.list().await?;
    Ok(Json(items))
}

pub async fn create(
    State(state): State<ApiState>,
    ApiJson(input): ApiJson<TagInput>,
) -> Result<(StatusCode, Json<Tag>), ApiError> {
    let svc = TagService::new(state.sea.clone());
    let t = svc.create(input).await?;
    let _ = state.app.emit("tag:updated", &t);
    Ok((StatusCode::CREATED, Json(t)))
}

pub async fn update(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    ApiJson(input): ApiJson<TagUpdate>,
) -> Result<Json<Tag>, ApiError> {
    let svc = TagService::new(state.sea.clone());
    let t = svc.update(&id, input).await?;
    let _ = state.app.emit("tag:updated", &t);
    Ok(Json(t))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let svc = TagService::new(state.sea.clone());
    svc.delete(&id).await?;
    let _ = state.app.emit("tag:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}
