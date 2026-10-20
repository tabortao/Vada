//! vada-api：Vada RESTful API + MCP 服务库（GPUI 重写分支 / 2026-10-20 workspace 化）
//!
//! 从 src-tauri 拆出的 axum HTTP 服务层，内部保留 `api` 子模块结构，
//! 因此既有 `crate::api::X` 引用路径零改动：
//! - [api::server]  ApiServer：启动 / 停止 / 重启（axum Router + tokio JoinHandle）
//! - [api::routes]  7 资源路由 + health（handler 直调 vada-core services）
//! - [api::mcp]     MCP（Model Context Protocol，Streamable HTTP 跨域）
//! - [api::auth]    Bearer Token 鉴权中间件
//!
//! 壳层（src-tauri）通过顶部 re-export 使用：`use vada_api::{ApiServer, ApiState}`。

pub mod api;

pub use api::{ApiError, ApiServer, ApiState};
