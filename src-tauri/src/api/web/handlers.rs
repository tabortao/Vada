//! v2.35.0：Web 端白名单接口
//!
//! 只暴露移动任务台所需的读写能力：
//! - `GET    /api/v1/tasks`                任务列表（支持 `deleted=true` 查垃圾桶）
//! - `GET    /api/v1/tasks/:id`            任务详情
//! - `POST   /api/v1/tasks`                新增任务（客户端 UUID 幂等）
//! - `PATCH  /api/v1/tasks/:id`            白名单字段更新（不含 status）
//! - `PATCH  /api/v1/tasks/:id/status`     改状态（乐观锁 expected_updated_at）
//! - `DELETE /api/v1/tasks/:id`            软删除（进垃圾桶）
//! - `POST   /api/v1/tasks/:id/restore`    垃圾桶恢复
//! - `GET    /api/v1/web/statuses`         任务状态字典
//! - `GET    /api/v1/projects`             项目（只读）
//! - `GET    /api/v1/tags`                 标签（只读）
//! - `GET    /api/v1/events`               SSE 事件流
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
use crate::db::models::task::{Task, TaskFilter, TaskInput, TaskUpdate};
use crate::db::models::task_status::TaskStatus;
use crate::services::project_service::ProjectService;
use crate::services::tag_service::TagService;
use crate::services::task_service::TaskService;
use crate::services::task_status_service::TaskStatusService;

/// 健康检查（公开）
pub async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "status": "ok",
        "app": "vada-web",
        "version": env!("CARGO_PKG_VERSION"),
    }))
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
    /// v2.35.0：`true` 时仅返回垃圾桶（软删除）任务
    #[serde(default)]
    pub deleted: Option<bool>,
}

impl TaskListQuery {
    fn into_filter(self) -> TaskFilter {
        TaskFilter {
            status: self.status,
            project_id: self.project_id,
            search: self.search,
            deleted: Some(self.deleted.unwrap_or(false)),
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
    pub description: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub due_date: Option<String>,
    #[serde(default = "default_priority")]
    pub priority: i32,
    #[serde(default)]
    pub tag_ids: Vec<String>,
}

fn default_priority() -> i32 {
    2
}

/// 优先级校验：0..=3
fn validate_priority(priority: i32) -> Result<(), ApiError> {
    if (0..=3).contains(&priority) {
        Ok(())
    } else {
        Err(ApiError::Invalid("priority 必须在 0..=3 之间".into()))
    }
}

/// 通用文本校验：长度上限 + 禁止控制字符（保留换行 / 制表）
fn validate_text(label: &str, value: &str, max_chars: usize) -> Result<(), ApiError> {
    if value.chars().count() > max_chars {
        return Err(ApiError::Invalid(format!("{label}最多 {max_chars} 个字符")));
    }
    if value.chars().any(|c| c.is_control() && c != '\n' && c != '\r' && c != '\t') {
        return Err(ApiError::Invalid(format!("{label}包含非法字符")));
    }
    Ok(())
}

pub async fn create_task(
    State(st): State<WebState>,
    ApiJson(body): ApiJson<CreateTaskBody>,
) -> Result<(StatusCode, Json<Task>), ApiError> {
    let title = body.title.trim().to_string();
    if title.is_empty() {
        return Err(ApiError::Invalid("任务标题不能为空".into()));
    }
    validate_text("任务标题", &title, 200)?;
    validate_priority(body.priority)?;
    if let Some(desc) = body.description.as_deref() {
        validate_text("任务描述", desc, 5000)?;
    }
    if body.tag_ids.len() > 50 {
        return Err(ApiError::Invalid("标签最多 50 个".into()));
    }
    if let Some(due) = body.due_date.as_deref() {
        validate_text("截止时间", due, 32)?;
    }

    // project_id 为空 → 收件箱（service 也会兜底，这里显式表达意图）
    let inbox = body.project_id.is_none();
    let input = TaskInput {
        title,
        project_id: body.project_id,
        description: body.description,
        priority: body.priority,
        due_date: body.due_date,
        started_at: None,
        estimated_minutes: None,
        is_favorite: false,
        inbox,
        tag_ids: body.tag_ids,
    };
    let svc = TaskService::new(st.api.sea.clone());
    let task = svc.create_with_id(input, body.id).await?;
    notify(&st, &task);
    Ok((StatusCode::CREATED, Json(task)))
}

/// PATCH 白名单字段更新（`deny_unknown_fields` 防止误透传 TaskUpdate）
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateTaskBody {
    #[serde(default)]
    pub expected_updated_at: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub priority: Option<i32>,
    #[serde(default)]
    pub due_date: Option<String>,
    #[serde(default)]
    pub tag_ids: Option<Vec<String>>,
    #[serde(default)]
    pub clear_description: Option<bool>,
    #[serde(default)]
    pub clear_due_date: Option<bool>,
    #[serde(default)]
    pub clear_project_id: Option<bool>,
}

pub async fn update_task(
    State(st): State<WebState>,
    Path(id): Path<String>,
    ApiJson(body): ApiJson<UpdateTaskBody>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(st.api.sea.clone());
    let current = svc.get(&id).await?;
    if let Some(expected) = body.expected_updated_at.as_deref() {
        if current.updated_at != expected {
            return Err(ApiError::Conflict(
                "任务已被其他端更新，请刷新后重试".into(),
            ));
        }
    }

    let title = match body.title {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.is_empty() {
                return Err(ApiError::Invalid("任务标题不能为空".into()));
            }
            validate_text("任务标题", &trimmed, 200)?;
            Some(trimmed)
        }
        None => None,
    };
    if let Some(desc) = body.description.as_deref() {
        validate_text("任务描述", desc, 5000)?;
    }
    if let Some(p) = body.priority {
        validate_priority(p)?;
    }
    if let Some(due) = body.due_date.as_deref() {
        validate_text("截止时间", due, 32)?;
    }
    if let Some(tags) = body.tag_ids.as_ref() {
        if tags.len() > 50 {
            return Err(ApiError::Invalid("标签最多 50 个".into()));
        }
    }

    let clear_project = body.clear_project_id == Some(true);
    let update = TaskUpdate {
        title,
        // clear_* 优先：对应字段不再透传，由 service 置空
        description: if body.clear_description == Some(true) {
            None
        } else {
            body.description
        },
        project_id: if clear_project { None } else { body.project_id },
        priority: body.priority,
        due_date: if body.clear_due_date == Some(true) {
            None
        } else {
            body.due_date
        },
        tag_ids: body.tag_ids,
        clear_description: body.clear_description,
        clear_due_date: body.clear_due_date,
        clear_project_id: body.clear_project_id,
        ..Default::default()
    };

    let task = svc.update(&id, update).await?;
    notify(&st, &task);
    Ok(Json(task))
}

/// 软删除（进入垃圾桶）
pub async fn delete_task(
    State(st): State<WebState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(st.api.sea.clone());
    svc.delete(&id).await?;
    let task = svc.get(&id).await?;
    notify(&st, &task);
    Ok(Json(task))
}

/// 从垃圾桶恢复
pub async fn restore_task(
    State(st): State<WebState>,
    Path(id): Path<String>,
) -> Result<Json<Task>, ApiError> {
    let svc = TaskService::new(st.api.sea.clone());
    let task = svc.restore(&id).await?;
    notify(&st, &task);
    Ok(Json(task))
}

/// 任务状态字典（支持桌面端自定义状态）
pub async fn list_statuses(
    State(st): State<WebState>,
) -> Result<Json<Vec<TaskStatus>>, ApiError> {
    let svc = TaskStatusService::new(st.api.sea.clone());
    Ok(Json(svc.list().await?))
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
