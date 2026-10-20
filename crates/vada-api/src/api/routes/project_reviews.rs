//! v2.9.0：项目复盘 handler
//!
//! 复用 [ProjectReviewService](vada_core::services::project_review_service::ProjectReviewService)。
//!
//! v2.9.1：所有写操作 emit `project_review:updated` 事件。

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use vada_core::db::models::project_review::{ProjectReview, ProjectReviewFilter, ProjectReviewInput};
use vada_core::services::project_review_service::ProjectReviewService;

#[derive(Debug, Deserialize, Default)]
pub struct ListQuery {
    #[serde(default)]
    pub project_id: Option<String>,
}

pub async fn list(
    State(state): State<ApiState>,
    Query(q): Query<ListQuery>,
) -> Result<Json<Vec<ProjectReview>>, ApiError> {
    let svc = ProjectReviewService::new(state.sea.clone());
    let filter = ProjectReviewFilter {
        project_id: q.project_id,
    };
    let items = svc.list(filter).await?;
    Ok(Json(items))
}

pub async fn get(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
) -> Result<Json<ProjectReview>, ApiError> {
    let svc = ProjectReviewService::new(state.sea.clone());
    let p = svc.get(&id).await?;
    Ok(Json(p))
}

pub async fn create(
    State(state): State<ApiState>,
    Path(project_id): Path<String>,
    ApiJson(input): ApiJson<CreateBody>,
) -> Result<(StatusCode, Json<ProjectReview>), ApiError> {
    let svc = ProjectReviewService::new(state.sea.clone());
    let payload = ProjectReviewInput {
        project_id,
        title: input.title,
        content: input.content,
        mood: input.mood,
    };
    let p = svc.create(payload).await?;
    let _ = state.sink.emit_json("project_review:updated", &p);
    Ok((StatusCode::CREATED, Json(p)))
}

#[derive(Debug, Deserialize)]
pub struct CreateBody {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub mood: Option<String>,
}

pub async fn update(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
    ApiJson(input): ApiJson<ProjectReviewInput>,
) -> Result<Json<ProjectReview>, ApiError> {
    let svc = ProjectReviewService::new(state.sea.clone());
    let p = svc.update(&id, input).await?;
    let _ = state.sink.emit_json("project_review:updated", &p);
    Ok(Json(p))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
) -> Result<StatusCode, ApiError> {
    let svc = ProjectReviewService::new(state.sea.clone());
    svc.delete(&id).await?;
    let _ = state.sink.emit_json("project_review:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}
