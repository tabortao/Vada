//! T-3033 / v2.13.0：JSON-RPC 2.0 协议类型
//!
//! 参考规范：<https://www.jsonrpc.org/specification>
//!
//! ## 字段约定
//!
//! - `jsonrpc` 必须为字符串 `"2.0"`
//! - `id` 通知（notification）时为 `null`/缺失
//! - `params` 任意 JSON 值（数组或对象）；缺失时按需取空 `Value::Null`
//! - 响应里 `result` 与 `error` **互斥**（通过 `skip_serializing_if` 保证）

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// JSON-RPC 2.0 请求（POST /mcp 请求体）
#[derive(Debug, Deserialize)]
pub struct JsonRpcRequest {
    /// 协议版本，必须为 `"2.0"`
    pub jsonrpc: String,
    /// 请求 ID（通知时为 None；响应时回传）
    #[serde(default)]
    pub id: Option<Value>,
    /// 方法名（如 `"tools/list"` / `"tools/call"`）
    pub method: String,
    /// 参数（缺省时为 `Value::Null`）
    #[serde(default)]
    pub params: Value,
}

/// JSON-RPC 2.0 成功 / 失败响应
///
/// 成功时 `result = Some(...)`、`error = None`；
/// 失败时反之。
#[derive(Debug, Serialize)]
pub struct JsonRpcResponse {
    /// 固定 `"2.0"`
    pub jsonrpc: &'static str,
    /// 回传请求 ID；通知的请求则填 `Value::Null`
    pub id: Value,
    /// 成功结果（与 error 互斥）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    /// 错误对象（与 result 互斥）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<JsonRpcError>,
}

/// JSON-RPC 2.0 错误对象
#[derive(Debug, Serialize, Clone)]
pub struct JsonRpcError {
    /// 错误码（标准 / 自定义）
    pub code: i32,
    /// 人类可读消息
    pub message: String,
    /// 附加数据（可选）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<Value>,
}

// ====================================================================
// 标准 JSON-RPC 错误码（参考规范）
// ====================================================================

/// 解析错误：服务端无法解析客户端发来的 JSON
pub const PARSE_ERROR: i32 = -32700;
/// 无效请求：JSON 合法但不符合 JSON-RPC 规范
pub const INVALID_REQUEST: i32 = -32600;
/// 方法不存在
pub const METHOD_NOT_FOUND: i32 = -32601;
/// 参数无效
pub const INVALID_PARAMS: i32 = -32602;
/// 内部错误
pub const INTERNAL_ERROR: i32 = -32603;

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_valid_request() {
        let raw = r#"{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}"#;
        let req: JsonRpcRequest = serde_json::from_str(raw).expect("parse");
        assert_eq!(req.jsonrpc, "2.0");
        assert_eq!(req.id, Some(json!(1)));
        assert_eq!(req.method, "tools/list");
        assert_eq!(req.params, json!({}));
    }

    #[test]
    fn parses_notification_without_id() {
        let raw = r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#;
        let req: JsonRpcRequest = serde_json::from_str(raw).expect("parse");
        assert_eq!(req.method, "notifications/initialized");
        assert!(req.id.is_none());
    }

    #[test]
    fn rejects_missing_method() {
        let raw = r#"{"jsonrpc":"2.0","id":1}"#;
        let res: Result<JsonRpcRequest, _> = serde_json::from_str(raw);
        assert!(res.is_err());
    }

    #[test]
    fn parses_any_jsonrpc_version_string() {
        // 注意：JSON-RPC 2.0 规范不要求服务端严格校验 `jsonrpc` 字段值；
        // 协议层只要求它是字符串（任意值都能反序列化）。
        // 真正的"必须是 2.0"校验在 handler 里做（见 [handle_post](crate::api::mcp::handlers::handle_post)）。
        let raw = r#"{"jsonrpc":"1.0","id":1,"method":"ping"}"#;
        let req: JsonRpcRequest = serde_json::from_str(raw).expect("should parse, even if non-2.0");
        assert_eq!(req.jsonrpc, "1.0");
    }

    #[test]
    fn response_result_serializes() {
        let resp = JsonRpcResponse {
            jsonrpc: "2.0",
            id: json!(1),
            result: Some(json!({"ok": true})),
            error: None,
        };
        let s = serde_json::to_string(&resp).unwrap();
        assert!(s.contains(r#""result":{"ok":true}"#));
        assert!(!s.contains(r#""error""#));
    }

    #[test]
    fn response_error_serializes() {
        let resp = JsonRpcResponse {
            jsonrpc: "2.0",
            id: json!(1),
            result: None,
            error: Some(JsonRpcError {
                code: METHOD_NOT_FOUND,
                message: "未知方法".to_string(),
                data: None,
            }),
        };
        let s = serde_json::to_string(&resp).unwrap();
        assert!(s.contains(r#""code":-32601"#));
        assert!(s.contains(r#""message":"未知方法""#));
        assert!(!s.contains(r#""result""#));
    }

    #[test]
    fn response_with_null_id_serializes() {
        let resp = JsonRpcResponse {
            jsonrpc: "2.0",
            id: Value::Null,
            result: Some(json!({})),
            error: None,
        };
        let s = serde_json::to_string(&resp).unwrap();
        assert!(s.contains(r#""id":null"#));
    }
}
