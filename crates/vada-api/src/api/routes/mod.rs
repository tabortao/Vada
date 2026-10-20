//! v2.9.0：API 路由集合
//!
//! 按资源拆分子文件（每个 ≤ 200 行，符合 AGENTS.md）：
//! - [health]          GET  /api/v1/health
//! - [projects]        CRUD /api/v1/projects[/:id]
//! - [tasks]           CRUD /api/v1/tasks[/:id]
//! - [tags]            CRUD /api/v1/tags[/:id]
//! - [sub_tasks]       /api/v1/tasks/:task_id/sub-tasks[/:id]
//! - [project_notes]   /api/v1/projects/:project_id/notes[/:id]
//! - [project_reviews] /api/v1/projects/:project_id/reviews[/:id]
//! - [payment_nodes]   /api/v1/projects/:project_id/payments[/:id]
//!
//! T-3033 / v2.13.0：在 `mcp.enabled = true` 时 merge MCP 子路由
//! - `POST   /mcp`         JSON-RPC 2.0 请求
//! - `GET    /mcp`         server→client SSE 流（暂 405）
//! - `DELETE /mcp`         会话终止（暂 405）
//! - `GET    /mcp/health`  健康检查（非 JSON-RPC）
//!
//! 所有写操作复用既有 `*Service`，handler 只做 DTO 转换。

pub mod health;
pub mod payment_nodes;
pub mod project_notes;
pub mod project_reviews;
pub mod projects;
pub mod sub_tasks;
pub mod tags;
pub mod tasks;

use axum::middleware;
use axum::routing::{delete, get, patch, post, put};
use axum::Router;
use tracing::info;

use crate::api::auth::auth_middleware;
use crate::api::mcp::build_mcp_router;
use crate::api::state::ApiState;

/// 构造完整 axum Router
///
/// - 公开端点：`/api/v1/health`
/// - 鉴权端点：所有 `/api/v1/*`（除 health 外）走 [auth_middleware]
/// - T-3033 / v2.13.0：MCP 端点（按 `mcp.enabled` 决定是否挂载）
pub async fn build_router(state: ApiState) -> Router {
    // 受保护子路由（全部走鉴权）
    let protected = Router::new()
        // 项目
        .route("/api/v1/projects", get(projects::list).post(projects::create))
        // v2.25.0：批量重排项目（POST /api/v1/projects/reorder，必须放在 :id 之前）
        .route("/api/v1/projects/reorder", post(projects::reorder))
        .route(
            "/api/v1/projects/:id",
            get(projects::get)
                .put(projects::update)
                .delete(projects::delete),
        )
        .route(
            "/api/v1/projects/:id/archive",
            post(projects::archive),
        )
        .route(
            "/api/v1/projects/:id/unarchive",
            post(projects::unarchive),
        )
        // 任务
        .route("/api/v1/tasks", get(tasks::list).post(tasks::create))
        // v2.18.0：固定路径（/counts、/trash、/reorder）必须放在 :id 之前，否则会被 :id 捕获
        // v2.16.0 T-3064：侧边栏 5 视图任务数量（TasksSecondaryPanel 数量徽章）
        .route("/api/v1/tasks/counts", get(tasks::counts))
        // v2.18.0：清空垃圾桶（DELETE /api/v1/tasks/trash）
        .route("/api/v1/tasks/trash", delete(tasks::purge_all))
        // v2.20.0：批量重排任务（POST /api/v1/tasks/reorder）
        .route("/api/v1/tasks/reorder", post(tasks::reorder))
        .route(
            "/api/v1/tasks/:id",
            get(tasks::get)
                .put(tasks::update)
                .delete(tasks::delete),
        )
        .route("/api/v1/tasks/:id/status", patch(tasks::set_status))
        .route("/api/v1/tasks/:id/complete", post(tasks::complete))
        .route("/api/v1/tasks/:id/reopen", post(tasks::reopen))
        // v2.18.0：永久删除 + 恢复（垃圾桶功能）
        .route("/api/v1/tasks/:id/purge", delete(tasks::purge))
        .route("/api/v1/tasks/:id/restore", post(tasks::restore))
        // 标签
        .route("/api/v1/tags", get(tags::list).post(tags::create))
        // v2.20.0：批量重排标签（POST /api/v1/tags/reorder，必须放在 :id 之前）
        .route("/api/v1/tags/reorder", post(tags::reorder))
        .route(
            "/api/v1/tags/:id",
            put(tags::update).delete(tags::delete),
        )
        // 子任务
        .route(
            "/api/v1/tasks/:task_id/sub-tasks",
            get(sub_tasks::list).post(sub_tasks::create),
        )
        .route(
            "/api/v1/sub-tasks/:id",
            patch(sub_tasks::update).delete(sub_tasks::delete),
        )
        .route(
            "/api/v1/sub-tasks/:id/toggle",
            post(sub_tasks::toggle_complete),
        )
        // 项目备注
        .route(
            "/api/v1/projects/:project_id/notes",
            get(project_notes::list).post(project_notes::create),
        )
        .route(
            "/api/v1/projects/:project_id/notes/:id",
            get(project_notes::get)
                .put(project_notes::update)
                .delete(project_notes::delete),
        )
        // 项目复盘
        .route(
            "/api/v1/projects/:project_id/reviews",
            get(project_reviews::list).post(project_reviews::create),
        )
        .route(
            "/api/v1/projects/:project_id/reviews/:id",
            get(project_reviews::get)
                .put(project_reviews::update)
                .delete(project_reviews::delete),
        )
        // 合同与收款
        .route(
            "/api/v1/projects/:project_id/payments",
            get(payment_nodes::list).post(payment_nodes::create),
        )
        .route(
            "/api/v1/projects/:project_id/payments/:id",
            get(payment_nodes::get)
                .put(payment_nodes::update)
                .delete(payment_nodes::delete),
        )
        .route(
            "/api/v1/projects/:project_id/payments/:id/received",
            post(payment_nodes::mark_received),
        )
        // 鉴权层
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth_middleware,
        ));

    // 公开子路由（不需要鉴权）
    let public = Router::new().route("/api/v1/health", get(health::health));

    // 合并公开 + 受保护
    let mut router = Router::new()
        .merge(public)
        .merge(protected)
        .with_state(state.clone());

    // T-3033 / v2.13.0：MCP 子路由（按 mcp.enabled 决定是否挂载）
    // - 与 RESTful API 共用端口 1421 + 共享 Bearer Token
    // - 独立的 CORS 层（不影响 /api/v1/*）
    if state.mcp_config.enabled {
        router = router.merge(build_mcp_router(state.clone()));
        info!("MCP 端点已挂载到 /mcp（与 RESTful API 共端口 1421）");
    }

    // 默认 404 处理器：返回标准 JSON 错误
    router.fallback(not_found_handler)
}

/// 404 fallback：返回结构化 JSON
async fn not_found_handler() -> crate::api::ApiError {
    crate::api::ApiError::NotFound("API 端点不存在".into())
}
