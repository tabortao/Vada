//! T-3033 / v2.13.0：MCP（Model Context Protocol）服务子模块
//!
//! ## 定位
//!
//! 在 Vada 内置 MCP 服务（Streamable HTTP 传输），供第三方 AI 工具
//! （Claude Desktop / Cursor / Windsurf / Cherry Studio 等）调用 Vada
//! 的 17 个 AI 工具。
//!
//! ## 设计
//!
//! - **同端口**：MCP 端点直接挂在 RESTful API 同端口 1421 的 `/mcp` 路径
//!   - 节省端口资源
//!   - 统一鉴权（共享 [ApiConfig.tokens](vada_core::db::models::settings::ApiConfig)）
//! - **零新依赖**：手写 axum + JSON-RPC 2.0 + tower-http::cors
//! - **协议规范**：参考 MCP 2025-03-26 Streamable HTTP
//!   - `POST /mcp`  — 客户端→服务端 JSON-RPC 请求
//!   - `GET  /mcp`  — 打开 server→client SSE 流（可选；本实现保留为 405）
//!   - `DELETE /mcp` — 终止会话（本实现保留为 405）
//! - **CORS**：仅作用于 `/mcp` 子路由，不影响 `/api/v1/*`
//!
//! ## 模块拆分
//!
//! - [protocol]  JSON-RPC 2.0 请求 / 响应 / 错误码常量
//! - [error]     McpError + JSON-RPC 错误码映射
//! - [handlers]  initialize / tools_list / tools_call / ping / 路由分发
//! - [router]    build_mcp_router(state) 构造 axum 子路由（含 CORS）
//!
//! ## 调用方
//!
//! - 由 [crate::api::routes::build_router] 在 `mcp.enabled = true` 时 merge
//! - 鉴权由 [crate::api::auth::auth_middleware] 统一处理（共享 Bearer Token）
//! - 工具由 [vada_core::ai::tools::ToolRegistry::default] 提供（17 个）

pub mod error;
pub mod handlers;
pub mod protocol;
pub mod router;

// 顶层 re-export：调用方常用 `crate::api::mcp::build_mcp_router`
pub use router::build_mcp_router;
