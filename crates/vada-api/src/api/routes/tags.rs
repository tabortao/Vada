//! v2.9.0：标签 CRUD handler
//!
//! 复用 [TagService](vada_core::services::tag_service::TagService)。
//!
//! v2.9.1：所有写操作 emit `tag:updated` 事件触发前端 UI 自动刷新。

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use vada_core::db::models::tag::{Tag, TagInput, TagReorderItem, TagUpdate};
use vada_core::services::tag_service::TagService;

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
    let _ = state.sink.emit_json("tag:updated", &t);
    Ok((StatusCode::CREATED, Json(t)))
}

pub async fn update(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    ApiJson(input): ApiJson<TagUpdate>,
) -> Result<Json<Tag>, ApiError> {
    let svc = TagService::new(state.sea.clone());
    let t = svc.update(&id, input).await?;
    let _ = state.sink.emit_json("tag:updated", &t);
    Ok(Json(t))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path(id): Path<String>,
) -> Result<StatusCode, ApiError> {
    let svc = TagService::new(state.sea.clone());
    svc.delete(&id).await?;
    let _ = state.sink.emit_json("tag:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}

/// v2.20.0：批量重排标签（同层级内 sort_order 整体重排）
///
/// - 用于侧边栏标签拖拽排序
/// - service 在事务内逐条 UPDATE sort_order
/// - 完成后 emit `tag:updated` 事件触发前端 invalidate
#[derive(Debug, Deserialize)]
pub struct ReorderBody {
    pub items: Vec<TagReorderItem>,
}

pub async fn reorder(
    State(state): State<ApiState>,
    ApiJson(body): ApiJson<ReorderBody>,
) -> Result<StatusCode, ApiError> {
    let svc = TagService::new(state.sea.clone());
    svc.reorder(body.items).await?;
    let _ = state.sink.emit_json("tag:updated", &());
    Ok(StatusCode::OK)
}
