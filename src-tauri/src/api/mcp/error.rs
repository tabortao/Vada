//! T-3033 / v2.13.0：MCP 错误类型 + JSON-RPC 错误码映射
//!
//! 所有 MCP handler 在内部返回 `Result<Value, McpError>`，
//! 由 [handle_post](crate::api::mcp::handlers::handle_post) 统一转为
//! JSON-RPC [JsonRpcError](crate::api::mcp::protocol::JsonRpcError) 响应。

use crate::api::mcp::protocol::{
    INTERNAL_ERROR, INVALID_PARAMS, INVALID_REQUEST, METHOD_NOT_FOUND, PARSE_ERROR,
};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

/// MCP 内部错误（handler 内部使用）
#[derive(Debug, thiserror::Error)]
pub enum McpError {
    /// JSON 解析失败（→ JSON-RPC `-32700`）
    #[error("JSON 解析失败: {0}")]
    Parse(String),

    /// 请求不符合 JSON-RPC 规范（→ JSON-RPC `-32600`）
    ///
    /// 当前未在 handler 中触发（JSON 解析失败走 [McpError::Parse]）；
    /// 保留变体以备未来扩展（如批处理 / 协议扩展）。
    #[allow(dead_code)]
    #[error("无效请求: {0}")]
    InvalidRequest(String),

    /// 方法不存在（→ JSON-RPC `-32601`）
    #[error("方法不存在: {0}")]
    MethodNotFound(String),

    /// 参数缺失或类型错误（→ JSON-RPC `-32602`）
    #[error("参数无效: {0}")]
    InvalidParams(String),

    /// 内部错误（→ JSON-RPC `-32603`）
    #[error("内部错误: {0}")]
    Internal(String),
}

impl McpError {
    /// 转 JSON-RPC 标准错误码
    pub fn code(&self) -> i32 {
        match self {
            McpError::Parse(_) => PARSE_ERROR,
            McpError::InvalidRequest(_) => INVALID_REQUEST,
            McpError::MethodNotFound(_) => METHOD_NOT_FOUND,
            McpError::InvalidParams(_) => INVALID_PARAMS,
            McpError::Internal(_) => INTERNAL_ERROR,
        }
    }

    /// v2.30.8：稳定字符串错误码（写入 JSON-RPC `error.data.code`）
    ///
    /// 与 IPC / HTTP / CLI 共用同一套语义（`not_found` / `invalid_argument` / `internal` …），
    /// 让 agent 无需解析中文文案即可分支处理。
    pub fn string_code(&self) -> &'static str {
        match self {
            McpError::Parse(_) => "parse_error",
            McpError::InvalidRequest(_) => "invalid_request",
            McpError::MethodNotFound(_) => "not_found",
            McpError::InvalidParams(_) => "invalid_argument",
            McpError::Internal(_) => "internal",
        }
    }

    /// 转 JSON-RPC 错误对象（用于响应体）
    ///
    /// v2.30.8：`data` 携带 `{ "code": "<稳定字符串>" }`，`code`/`message` 仍按 JSON-RPC 标准。
    pub fn to_json_rpc_error(&self) -> crate::api::mcp::protocol::JsonRpcError {
        crate::api::mcp::protocol::JsonRpcError {
            code: self.code(),
            message: self.to_string(),
            data: Some(serde_json::json!({ "code": self.string_code() })),
        }
    }
}

impl From<serde_json::Error> for McpError {
    fn from(e: serde_json::Error) -> Self {
        McpError::Parse(e.to_string())
    }
}

impl From<anyhow::Error> for McpError {
    fn from(e: anyhow::Error) -> Self {
        McpError::Internal(e.to_string())
    }
}

/// 直接把 [McpError] 转成 axum [Response]（JSON-RPC 错误响应体）
///
/// 给 handler 内部 `?` 操作符用：返回 `Result<Response, McpError>` 后
/// 由上层 `IntoResponse` 自动渲染。
impl IntoResponse for McpError {
    fn into_response(self) -> Response {
        use axum::Json;
        let body = crate::api::mcp::protocol::JsonRpcResponse {
            jsonrpc: "2.0",
            id: serde_json::Value::Null,
            result: None,
            error: Some(self.to_json_rpc_error()),
        };
        (StatusCode::OK, Json(body)).into_response()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::mcp::protocol::{INTERNAL_ERROR, INVALID_PARAMS, INVALID_REQUEST, METHOD_NOT_FOUND, PARSE_ERROR};

    #[test]
    fn error_code_mapping() {
        assert_eq!(McpError::Parse("x".into()).code(), PARSE_ERROR);
        assert_eq!(McpError::InvalidRequest("x".into()).code(), INVALID_REQUEST);
        assert_eq!(McpError::MethodNotFound("x".into()).code(), METHOD_NOT_FOUND);
        assert_eq!(McpError::InvalidParams("x".into()).code(), INVALID_PARAMS);
        assert_eq!(McpError::Internal("x".into()).code(), INTERNAL_ERROR);
    }

    #[test]
    fn to_json_rpc_error_includes_code_and_message() {
        let e = McpError::InvalidParams("缺少 name".into());
        let j = e.to_json_rpc_error();
        assert_eq!(j.code, -32602);
        assert!(j.message.contains("缺少 name"));
        // v2.30.8：data 带稳定字符串 code，供 agent 识别
        let data = j.data.expect("data 应存在");
        assert_eq!(data["code"], "invalid_argument");
    }

    #[test]
    fn string_code_mapping() {
        assert_eq!(McpError::Parse("x".into()).string_code(), "parse_error");
        assert_eq!(
            McpError::InvalidRequest("x".into()).string_code(),
            "invalid_request"
        );
        assert_eq!(
            McpError::MethodNotFound("x".into()).string_code(),
            "not_found"
        );
        assert_eq!(
            McpError::InvalidParams("x".into()).string_code(),
            "invalid_argument"
        );
        assert_eq!(McpError::Internal("x".into()).string_code(), "internal");
    }

    #[test]
    fn serde_json_error_maps_to_parse() {
        let r: Result<serde_json::Value, _> = serde_json::from_str("not json");
        let e: McpError = r.unwrap_err().into();
        assert_eq!(e.code(), PARSE_ERROR);
    }
}
