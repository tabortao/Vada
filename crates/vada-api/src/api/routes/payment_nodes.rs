//! v2.9.0：合同与收款 handler
//!
//! 复用 [PaymentService](vada_core::services::payment_service::PaymentService)。
//!
//! v2.9.1：所有写操作 emit `payment:updated` 事件。

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;

use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::api::state::ApiState;
use vada_core::db::models::payment_node::{
    PaymentFilter, PaymentNode, PaymentNodeInput, PaymentReceiveInput,
};
use vada_core::services::payment_service::PaymentService;

#[derive(Debug, Deserialize, Default)]
pub struct ListQuery {
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
}

pub async fn list(
    State(state): State<ApiState>,
    Query(q): Query<ListQuery>,
) -> Result<Json<Vec<PaymentNode>>, ApiError> {
    let svc = PaymentService::new(state.sea.clone());
    let filter = PaymentFilter {
        project_id: q.project_id,
        status: q.status,
    };
    let items = svc.list(filter).await?;
    Ok(Json(items))
}

pub async fn get(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
) -> Result<Json<PaymentNode>, ApiError> {
    let svc = PaymentService::new(state.sea.clone());
    let p = svc.get(&id).await?;
    Ok(Json(p))
}

pub async fn create(
    State(state): State<ApiState>,
    Path(_project_id): Path<String>,
    ApiJson(input): ApiJson<PaymentNodeInput>,
) -> Result<(StatusCode, Json<PaymentNode>), ApiError> {
    let svc = PaymentService::new(state.sea.clone());
    let p = svc.create(input).await?;
    let _ = state.sink.emit_json("payment:updated", &p);
    Ok((StatusCode::CREATED, Json(p)))
}

pub async fn update(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
    ApiJson(input): ApiJson<PaymentNodeInput>,
) -> Result<Json<PaymentNode>, ApiError> {
    let svc = PaymentService::new(state.sea.clone());
    let p = svc.update(&id, input).await?;
    let _ = state.sink.emit_json("payment:updated", &p);
    Ok(Json(p))
}

pub async fn delete(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
) -> Result<StatusCode, ApiError> {
    let svc = PaymentService::new(state.sea.clone());
    svc.delete(&id).await?;
    let _ = state.sink.emit_json("payment:updated", &id);
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize)]
pub struct MarkReceivedBody {
    pub actual_amount: f64,
    pub actual_date: String,
}

pub async fn mark_received(
    State(state): State<ApiState>,
    Path((_project_id, id)): Path<(String, String)>,
    ApiJson(body): ApiJson<MarkReceivedBody>,
) -> Result<Json<PaymentNode>, ApiError> {
    let svc = PaymentService::new(state.sea.clone());
    let input = PaymentReceiveInput {
        id,
        actual_amount: body.actual_amount,
        actual_date: body.actual_date,
    };
    let p = svc.mark_received(input).await?;
    let _ = state.sink.emit_json("payment:updated", &p);
    Ok(Json(p))
}
