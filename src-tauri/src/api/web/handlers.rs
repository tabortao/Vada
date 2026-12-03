//! v2.33.1：Web 端白名单接口
//!
//! 只暴露 MVP 所需的读写能力：
//! - `GET  /api/v1/tasks`               任务列表
//! - `GET  /api/v1/tasks/:id`           任务详情
//! - `POST /api/v1/tasks`               新增任务（客户端 UUID 幂等）
//! - `PATCH /api/v1/tasks/:id/status`   改状态（乐观锁 expected_updated_at）
//! - `GET  /api/v1/projects`            项目（只读）
//! - `GET  /api/v1/tags`                标签（只读）
//! - `GET  /api/v1/events`              SSE 事件流
//!
//! 其余能力（MCP / 设置 / 备份 / AI / 附件 / 导出 / 报告等）**不挂载**。

use std::convert::Infallible;
use std::time::Duration;

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::Json;
use serde::Deserialize;
use tauri::Emitter;
use tokio::sync::broadcast;

use super::WebState;
use crate::api::error::ApiError;
use crate::api::extractor::ApiJson;
use crate::db::models::task::{Task, TaskFilter, TaskInput};
use crate::services::project_service::ProjectService;
use crate::services::tag_service::TagService;
use crate::services::task_service::TaskService;

/// 健康检查（公开）
pub async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok", "app": "vada-web" }))
}

/// 任务列表查询参数（只保留安全子集）
#[derive(Debug, Deserialize, Default)]
pub struct TaskListQuery {
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub search: Option<String>,
}

impl TaskListQuery {
    fn into_filter(self) -> TaskFilter {
        TaskFilter {
            status: self.status,
            project_id: self.project_id,
            search: self.search,
            // Web 端永远不展示垃圾桶
            deleted: Some(false),
            ..Default::default()
        }
    }
}

pub async fn list_tasks(
    State(st): State<WebState>,
    Query(q): Query<TaskListQuery>,
) -> Result<Json<Vec<Task>>, ApiError> {
    let svc = TaskService::new(st.api.sea.clone());
    Ok(Json(svc.list(q.into_filter()).await?))
}

pub async fn get_task(
    State(st): State<WebState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(st.api.sea.clone());
    Ok(Json(svc.get(&id).await?))
}

/// 新增任务请求体（`id` 由浏览器 `crypto.randomUUID()` 生成，用于幂等）
#[derive(Debug, Deserialize)]
pub struct CreateTaskBody {
    #[serde(default)]
    pub id: Option<String>,
    pub title: String,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub due_date: Option<String>,
    #[serde(default = "default_priority")]
    pub priority: i32,
}

fn default_priority() -> i32 {
    2
}

pub async fn create_task(
    State(st): State<WebState>,
    ApiJson(body): ApiJson<CreateTaskBody>,
) -> Result<(StatusCode, Json<Task>), ApiError> {
    let title = body.title.trim().to_string();
    if title.is_empty() {
        return Err(ApiError::Invalid("任务标题不能为空".into()));
    }
    if title.chars().count() > 200 {
        return Err(ApiError::Invalid("任务标题最多 200 个字符".into()));
    }

    let input = TaskInput {
        title,
        project_id: body.project_id,
        description: None,
        priority: body.priority,
        due_date: body.due_date,
        started_at: None,
        estimated_minutes: None,
        is_favorite: false,
        inbox: false,
        tag_ids: Vec::new(),
    };
    let svc = TaskService::new(st.api.sea.clone());
    let task = svc.create_with_id(input, body.id).await?;
    notify(&st, &task);
    Ok((StatusCode::CREATED, Json(task)))
}

/// 改状态请求体（带乐观锁）
#[derive(Debug, Deserialize)]
pub struct StatusBody {
    pub status: String,
    #[serde(default)]
    pub expected_updated_at: Option<String>,
}

pub async fn set_task_status(
    State(st): State<WebState>,
    Path(id): Path<String>,
    ApiJson(body): ApiJson<StatusBody>,
) -> Result<Json<Task>, ApiError> {
    if body.status.trim().is_empty() {
        return Err(ApiError::Invalid("status 不能为空".into()));
    }
    let svc = TaskService::new(st.api.sea.clone());
    // 乐观锁：客户端看到的时间戳与服务端不一致 → 409，让前端回滚并刷新
    if let Some(expected) = body.expected_updated_at.as_deref() {
        let current = svc.get(&id).await?;
        if current.updated_at != expected {
            return Err(ApiError::Conflict(
                "任务已被其他端更新，请刷新后重试".into(),
            ));
        }
    }
    let task = svc.set_status(&id, body.status.trim()).await?;
    notify(&st, &task);
    Ok(Json(task))
}

pub async fn list_projects(
    State(st): State<WebState>,
) -> Result<Json<Vec<crate::db::models::project::Project>>, ApiError> {
    let svc = ProjectService::new(st.api.sea.clone());
    // 只读且仅 active；归档项目不在 Web 端展示
    Ok(Json(svc.list(false, None).await?))
}

pub async fn list_tags(
    State(st): State<WebState>,
) -> Result<Json<Vec<crate::db::models::tag::Tag>>, ApiError> {
    let svc = TagService::new(st.api.sea.clone());
    Ok(Json(svc.list().await?))
}

/// SSE 事件流：桌面端与 Web 写入都会推送，前端收到后 refetch
pub async fn events(
    State(st): State<WebState>,
) -> Sse<impl futures::Stream<Item = Result<Event, Infallible>>> {
    let rx = st.events.subscribe();
    let stream = futures::stream::unfold(rx, |mut rx| async move {
        loop {
            match rx.recv().await {
                Ok(message) => return Some((Ok(Event::default().data(message)), rx)),
                // 客户端消费过慢导致丢事件：跳过即可，前端会重新拉全量
                Err(broadcast::error::RecvError::Lagged(_)) => continue,
                Err(broadcast::error::RecvError::Closed) => return None,
            }
        }
    });
    Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(20))
            .text("ping"),
    )
}

/// 写入后通知：Web SSE + 桌面 Tauri 事件（让主窗口自动刷新）
fn notify(st: &WebState, task: &Task) {
    let _ = st.events.send("task:updated".to_string());
    let _ = st.api.app.emit("task:updated", task);
}
