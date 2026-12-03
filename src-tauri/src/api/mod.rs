//! v2.9.0：RESTful API 服务
//!
//! 架构：
//! - [ApiServer](server::ApiServer) 持有 axum Router + tokio::task::JoinHandle
//! - 启动 / 停止 / 重启由 [AppState](crate::AppState) 调用
//! - 所有 handler 内部直接调用既有 `*Service`（[TaskService](crate::services::task_service::TaskService) 等），复用业务逻辑
//!
//! 模块拆分：
//! - [auth]   Bearer Token 鉴权中间件
//! - [error]  统一 ApiError → JSON 响应
//! - [routes] 按资源拆分的 handler
//! - [mcp]    v2.13.0：MCP（Model Context Protocol）服务子模块
//! - [state]  ApiState（axum State 适配）
//! - [server] 启动 / 停止 / 重启

pub mod auth;
pub mod error;
pub mod extractor;
pub mod mcp;
pub mod routes;
pub mod server;
pub mod state;
// v2.33.1：本机 Web 端（独立端口 1422，登录 Cookie 认证）
pub mod web;

pub use error::ApiError;
pub use server::ApiServer;
pub use state::ApiState;
