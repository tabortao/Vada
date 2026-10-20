//! T-3033 / v2.13.0：MCP 子路由构造
//!
//! 把 `POST /mcp` / `GET /mcp` / `DELETE /mcp` / `GET /mcp/health`
//! 注册到 [axum::Router]，挂上 Bearer Token 鉴权 + 可选 CORS。
//!
//! ## 鉴权
//!
//! 直接复用 [crate::api::auth::auth_middleware]（同一份 Bearer Token 列表
//! 同时鉴权 RESTful API 与 MCP）。
//!
//! ## CORS
//!
//! 仅作用于 `/mcp` 子路由，**不影响** `/api/v1/*`。
//! - `cors_enabled = false` → 完全不挂 CORS 层
//! - `cors_origins` 含 `"*"` → 全部放行（`CorsLayer::allow_origin(Any)`）
//! - 否则按白名单逐项校验

use axum::middleware;
use axum::routing::{get, post};
use axum::Router;
use tower_http::cors::{Any, CorsLayer};

use crate::api::auth::auth_middleware;
use crate::api::mcp::handlers::{handle_delete, handle_get, handle_health, handle_post};
use crate::api::state::ApiState;
use vada_core::db::models::settings::McpConfig;

/// 构造 `/mcp` 子路由（鉴权 + 可选 CORS）
///
/// 调用方：[crate::api::routes::build_router] 在 `mcp.enabled = true` 时 merge。
pub fn build_mcp_router(state: ApiState) -> Router {
    // 1. 注册 4 个端点（鉴权由子 Router 统一挂）
    let mut router = Router::new()
        .route("/mcp", post(handle_post).get(handle_get).delete(handle_delete))
        .route("/mcp/health", get(handle_health))
        .with_state(state.clone())
        .layer(middleware::from_fn_with_state(
            state.clone(),
            auth_middleware,
        ));

    // 2. 可选 CORS 层
    if state.mcp_config.cors_enabled {
        let cfg: &McpConfig = &state.mcp_config;
        let mut cors = CorsLayer::new()
            .allow_methods(Any)
            .allow_headers(Any);
        if cfg.cors_origins.iter().any(|s| s == "*") {
            cors = cors.allow_origin(Any);
        } else {
            // 用户配置的具体 origin 列表
            let origins: Vec<_> = cfg
                .cors_origins
                .iter()
                .filter_map(|s| s.parse().ok())
                .collect();
            if !origins.is_empty() {
                cors = cors.allow_origin(origins);
            } else {
                // 配置列表为空 → 兜底全部放行
                cors = cors.allow_origin(Any);
            }
        }
        router = router.layer(cors);
    }

    router
}

/// 引用 [McpConfig] 的只读方法（供 [ApiState] 持有时使用）
#[allow(dead_code)]
pub fn cors_enabled(cfg: &McpConfig) -> bool {
    cfg.cors_enabled
}
