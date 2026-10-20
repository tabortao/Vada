//! v2.9.0：项目备注 handler
//!
//! 复用 [ProjectNoteService](vada_core::services::project_note_service::ProjectNoteService)。
//!
//! v2.9.1：所有写操作 emit `project_note:updated` 事件。

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use vada_core::db::models::project_note::{ProjectNote, ProjectNoteFilter, ProjectNoteInput};
use vada_core::services::project_note_service::ProjectNoteService;

#[derive(Debug, Deserialize, Default)]
pub struct ListQuery {
    #[serde(default)]
    pub project_id: Option<String>,
}

pub async fn list(
    State(state): State<ApiState>,
    Query(q): Query<ListQuery>,
) -> Result<Json<Vec<ProjectNote>>, ApiError> {
    let svc = ProjectNoteService::new(state.sea.clone());
    let filter = ProjectNoteFilter {
        project_id: q.project_id,
    };
    let items = svc.list(filter).await?;
    Ok(Json(items))
}

pub async fn get(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
) -> Result<Json<ProjectNote>, ApiError> {
    let svc = ProjectNoteService::new(state.sea.clone());
    let p = svc.get(&id).await?;
    Ok(Json(p))
}

pub async fn create(
    State(state): State<ApiState>,
    Path(project_id): Path<String>,
    ApiJson(body): ApiJson<CreateBody>,
) -> Result<(StatusCode, Json<ProjectNote>), ApiError> {
    let svc = ProjectNoteService::new(state.sea.clone());
    let input = ProjectNoteInput {
        project_id,
        content: body.content,
    };
    let p = svc.create(input).await?;
    let _ = state.sink.emit_json("project_note:updated", &p);
    Ok((StatusCode::CREATED, Json(p)))
}

#[derive(Debug, Deserialize)]
pub struct CreateBody {
    #[serde(default)]
    pub content: String,
}

pub async fn update(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
    ApiJson(input): ApiJson<ProjectNoteInput>,
) -> Result<Json<ProjectNote>, ApiError> {
    let svc = ProjectNoteService::new(state.sea.clone());
    let p = svc.update(&id, input).await?;
    let _ = state.sink.emit_json("project_note:updated", &p);
    Ok(Json(p))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
) -> Result<StatusCode, ApiError> {
    let svc = ProjectNoteService::new(state.sea.clone());
    svc.delete(&id).await?;
    let _ = state.sink.emit_json("project_note:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}
