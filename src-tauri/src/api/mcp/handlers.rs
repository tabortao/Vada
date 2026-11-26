//! T-3033 / v2.13.0：MCP 协议 handler
//!
//! 实现 JSON-RPC 2.0 over Streamable HTTP：
//! - `POST /mcp`         — 客户端→服务端请求（initialize / ping / tools/list / tools/call / notifications/*）
//! - `GET  /mcp`         — 保留为 405（暂不实现 server→client SSE 流）
//! - `DELETE /mcp`       — 保留为 405（暂不实现会话终止）
//! - `GET  /mcp/health`  — 健康检查（非 JSON-RPC，便于监控）
//!
//! ## 工具复用
//!
//! 所有 `tools/call` 请求直接走 [ToolRegistry::default] 的 17 个 AI 工具
//! （与 v2.11.0 启用的 OpenAI function calling 共享同一份实现）。

use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::{json, Value};
use tracing::{debug, warn};

use crate::ai::tools::{ToolContext, ToolRegistry};
use crate::api::mcp::error::McpError;
use crate::api::mcp::protocol::{
    JsonRpcError, JsonRpcRequest, JsonRpcResponse, INVALID_REQUEST, PARSE_ERROR,
};
use crate::api::state::ApiState;

// ====================================================================
// Streamable HTTP 入口
// ====================================================================

/// `POST /mcp` 主入口
///
/// - 解析 JSON-RPC 请求体
/// - 路由到对应 handler
/// - 默认返回 JSON 响应；客户端 `Accept: text/event-stream` 时返回 SSE 流
pub async fn handle_post(
    State(state): State<ApiState>,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> Response {
    // 1. 解析 JSON-RPC 请求体
    let req: JsonRpcRequest = match serde_json::from_slice::<JsonRpcRequest>(&body) {
        Ok(r) if r.jsonrpc == "2.0" => r,
        Ok(_) => {
            return make_error_response(
                Value::Null,
                INVALID_REQUEST,
                "invalid_request",
                "jsonrpc 必须为 2.0".to_string(),
            )
        }
        Err(e) => {
            return make_error_response(
                Value::Null,
                PARSE_ERROR,
                "parse_error",
                format!("JSON 解析失败: {e}"),
            )
        }
    };

    // 2. 路由到对应 handler
    let response_value = match dispatch(&state, &req).await {
        Ok(v) => v,
        Err(e) => {
            warn!("MCP {} 失败: {e}", req.method);
            return make_error_response(
                req.id.clone().unwrap_or(Value::Null),
                e.code(),
                e.string_code(),
                e.to_string(),
            );
        }
    };

    // 3. 通知（无 id）→ 204 No Content（按 JSON-RPC 规范，notification 不返回响应）
    if req.id.is_none() {
        return StatusCode::NO_CONTENT.into_response();
    }

    // 4. 构造 JSON-RPC 响应
    let resp = JsonRpcResponse {
        jsonrpc: "2.0",
        id: req.id.clone().unwrap(),
        result: Some(response_value),
        error: None,
    };

    // 5. 按 Accept 头决定返回格式
    let accept = headers
        .get(axum::http::header::ACCEPT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if accept.contains("text/event-stream") {
        sse_response(&resp)
    } else {
        Json(resp).into_response()
    }
}

/// `GET /mcp` — 暂不实现 server→client SSE 流
///
/// 按 Streamable HTTP 规范保留该路径；当前返回 405 让客户端知道
/// 服务端暂不支持主动推送（仍可走 POST 单请求响应）。
pub async fn handle_get() -> Response {
    (
        StatusCode::METHOD_NOT_ALLOWED,
        [("allow", "POST, DELETE")],
        Json(json!({
            "error": {
                "code": -32601,
                "message": "GET /mcp 暂未实现（不支持 server→client 推送流）"
            }
        })),
    )
        .into_response()
}

/// `DELETE /mcp` — 暂不实现会话终止
///
/// MCP 会话目前是无状态单请求响应（无 session 概念）；
/// 保留该路径仅为符合 Streamable HTTP 规范。
pub async fn handle_delete() -> Response {
    (
        StatusCode::METHOD_NOT_ALLOWED,
        [("allow", "POST, GET")],
        Json(json!({
            "error": {
                "code": -32601,
                "message": "DELETE /mcp 暂未实现（MCP 当前无会话状态）"
            }
        })),
    )
        .into_response()
}

/// `GET /mcp/health` — 健康检查（非 JSON-RPC）
///
/// 供运维 / 监控判断 MCP 是否在线；不影响 JSON-RPC 协议本身。
pub async fn handle_health() -> Json<Value> {
    Json(json!({
        "status": "ok",
        "service": "vada-mcp",
        "version": env!("CARGO_PKG_VERSION"),
        "tools_count": ToolRegistry::default().all().len(),
    }))
}

// ====================================================================
// JSON-RPC 方法分发
// ====================================================================

/// 路由到对应方法
///
/// 已知方法：
/// - `initialize` / `notifications/initialized` — 握手
/// - `ping` — 健康检查
/// - `tools/list` — 列出全部工具
/// - `tools/call` — 执行工具
async fn dispatch(state: &ApiState, req: &JsonRpcRequest) -> Result<Value, McpError> {
    match req.method.as_str() {
        "initialize" => initialize(req.params.clone()),
        "notifications/initialized" => {
            // 客户端确认握手完成（无操作；按 JSON-RPC 通知规范不返回内容）
            debug!("MCP 客户端通知: initialized");
            Ok(json!({}))
        }
        "ping" => ping(),
        "tools/list" => tools_list(),
        "tools/call" => tools_call(state, req.params.clone()).await,
        other => Err(McpError::MethodNotFound(other.to_string())),
    }
}

// ====================================================================
// MCP 方法实现
// ====================================================================

/// `initialize` — 握手
///
/// 返回 serverInfo + 能力清单 + 服务端当前时间。
/// 多个时间字段供 LLM 用：
/// - `server_now`：ISO-8601 UTC（v2.13.1 起，机器友好）
/// - `current_date` / `current_time` / `timezone`：本地时区分项（v2.13.3 起，LLM 友好）
///
/// 业界主流反幻觉方案（Omi #4841 / Squad #960 / Ansvisor #136 / Hermes #49407）
/// 共识：把"当前日期"作为基础设施注入到 LLM 上下文。MCP 标准协议中
/// initialize 是最标准的位置，LLM 工具调用前必然先调。
fn initialize(_params: Value) -> Result<Value, McpError> {
    let now_utc = chrono::Utc::now();
    // v2.13.3 暂硬编码 +08:00（Vada 99% 中国用户）；未来支持多用户时改为 settings
    let local = now_utc.with_timezone(&chrono::FixedOffset::east_opt(8 * 3600).unwrap());
    Ok(json!({
        "protocolVersion": "2025-03-26",
        "serverInfo": {
            "name": "vada-mcp",
            "version": env!("CARGO_PKG_VERSION"),
        },
        "capabilities": {
            "tools": { "listChanged": false }
        },
        // v2.13.1 / T-3033-fix：服务端当前时间（ISO-8601 UTC）
        // v2.13.3 / T-3033-fix3：补全本地时区分项，便于 LLM 处理"中午/晚上"等口语
        "server_now": now_utc.to_rfc3339(),
        "current_date": local.format("%Y-%m-%d").to_string(),
        "current_time": local.format("%H:%M:%S").to_string(),
        "timezone": "Asia/Shanghai",
    }))
}

/// `ping` — 健康检查
fn ping() -> Result<Value, McpError> {
    Ok(json!({}))
}

/// `tools/list` — 列出全部 AI 工具
///
/// 返回 MCP 标准 `tools` 数组（`name` / `description` / `inputSchema`）。
/// 工具 schema 来自 [Tool::parameters]（OpenAI JSON Schema），
/// 与 MCP `inputSchema` 字段在结构上完全兼容。
fn tools_list() -> Result<Value, McpError> {
    let registry = ToolRegistry::default();
    let tools: Vec<Value> = registry
        .all()
        .iter()
        .map(|t| {
            json!({
                "name": t.name,
                "description": t.description,
                "inputSchema": t.parameters,
            })
        })
        .collect();
    Ok(json!({ "tools": tools }))
}

/// `tools/call` — 执行工具
///
/// 参数格式（按 MCP 规范）：
/// ```json
/// { "name": "list_projects", "arguments": { ... } }
/// ```
///
/// 返回 MCP 标准 `content` 数组（这里只发 `text` 类型，文本为 JSON 序列化结果）。
async fn tools_call(state: &ApiState, params: Value) -> Result<Value, McpError> {
    // 1. 解析 name / arguments（纯函数，先校验 → 出错不触碰 state）
    let (name, arguments) = parse_tools_call_params(&params)?;

    // 2. 查找工具
    let registry = ToolRegistry::default();
    let tool = registry
        .get(name)
        .ok_or_else(|| McpError::InvalidParams(format!("未知工具: {name}")))?;

    // 3. 构造 ToolContext 并执行
    let ctx = ToolContext::new(
        state.sea.clone(),
        state.data_dir.clone(),
        state.app.clone(),
    );
    // v2.30.8：工具执行失败改为 MCP 标准 `isError: true` 结果，
    // 文本内容为结构化 `{ code, message }`，agent 可直接按 code 分支（无需匹配中文文案）。
    let result = match tool.handler.execute(&ctx, arguments).await {
        Ok(v) => v,
        Err(e) => return Ok(tool_error_result(e.code(), &e.to_string())),
    };

    // 4. 返回 MCP 标准 content
    let text = serde_json::to_string_pretty(&result)
        .unwrap_or_else(|_| result.to_string());
    Ok(json!({
        "content": [{
            "type": "text",
            "text": text,
        }],
        "isError": false,
    }))
}

/// 构造 MCP 工具错误结果（`isError: true` + 结构化文本）
///
/// 抽成纯函数便于单测：不依赖 ApiState / 真实 DB。
fn tool_error_result(code: &str, message: &str) -> Value {
    let payload = json!({ "code": code, "message": message });
    let text = serde_json::to_string_pretty(&payload).unwrap_or_else(|_| payload.to_string());
    json!({
        "content": [{
            "type": "text",
            "text": text,
        }],
        "isError": true,
    })
}

/// 解析 `tools/call` 参数为 `(name, arguments)`。
///
/// 抽出来便于单测：不依赖 ApiState / 真实 DB。
fn parse_tools_call_params(
    params: &Value,
) -> Result<(&str, Value), McpError> {
    let name = params
        .get("name")
        .and_then(|v| v.as_str())
        .ok_or_else(|| McpError::InvalidParams("缺少参数 name".into()))?;
    let arguments = params
        .get("arguments")
        .cloned()
        .unwrap_or_else(|| json!({}));
    Ok((name, arguments))
}

// ====================================================================
// 内部工具：错误响应 + SSE
// ====================================================================

/// 构造错误响应（axum Response）
///
/// v2.30.8：`string_code` 写入 `error.data.code`，让 agent 与客户端无需解析
/// 中文文案即可识别错误类型（与 IPC / HTTP / CLI 共用同一套稳定枚举）。
fn make_error_response(id: Value, code: i32, string_code: &str, message: String) -> Response {
    let body = JsonRpcResponse {
        jsonrpc: "2.0",
        id,
        result: None,
        error: Some(JsonRpcError {
            code,
            message,
            data: Some(json!({ "code": string_code })),
        }),
    };
    Json(body).into_response()
}

/// 包装单条 JSON-RPC 响应为 SSE 流
///
/// 客户端 `Accept: text/event-stream` 时使用；
/// 这里只有一条消息，发送后即关闭流。
fn sse_response(resp: &JsonRpcResponse) -> Response {
    let data = serde_json::to_string(resp).unwrap_or_default();
    let body = format!("event: message\ndata: {data}\n\n");
    Response::builder()
        .status(StatusCode::OK)
        .header(axum::http::header::CONTENT_TYPE, "text/event-stream")
        .header("cache-control", "no-cache")
        .body(axum::body::Body::from(body))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::tools::ToolRegistry;
    use serde_json::json;

    #[test]
    fn initialize_returns_server_info() {
        let v = initialize(json!({})).expect("ok");
        assert_eq!(v["protocolVersion"], "2025-03-26");
        assert_eq!(v["serverInfo"]["name"], "vada-mcp");
        assert!(v["capabilities"]["tools"].is_object());
    }

    /// v2.13.3 / T-3033-fix3：initialize 必须含本地时区时间字段
    /// （业界共识：把当前日期作为基础设施注入 LLM 上下文，参考 Omi #4841 / Squad #960）
    #[test]
    fn initialize_returns_local_timezone_fields() {
        let v = initialize(json!({})).expect("ok");
        // server_now（机器友好，ISO-8601 UTC）— v2.13.1 已有
        assert!(v["server_now"].is_string());
        let server_now = v["server_now"].as_str().unwrap();
        assert!(server_now.contains("T"), "server_now 必须是 ISO-8601 格式");
        assert!(server_now.contains("Z") || server_now.contains("+") || server_now.contains("-"),
                "server_now 必须带时区标记");
        // current_date / current_time / timezone — v2.13.3 新增
        assert!(v["current_date"].is_string(), "必须有 current_date 字段");
        assert!(v["current_time"].is_string(), "必须有 current_time 字段");
        assert!(v["timezone"].is_string(), "必须有 timezone 字段");
        assert_eq!(v["timezone"], "Asia/Shanghai");
        // current_date 形如 "2026-07-24"
        let cd = v["current_date"].as_str().unwrap();
        assert_eq!(cd.len(), 10, "current_date 必须是 YYYY-MM-DD");
        assert!(cd.chars().nth(4) == Some('-') && cd.chars().nth(7) == Some('-'));
        // current_time 形如 "09:05:00"
        let ct = v["current_time"].as_str().unwrap();
        assert_eq!(ct.len(), 8, "current_time 必须是 HH:MM:SS");
    }

    #[test]
    fn ping_returns_empty_object() {
        let v = ping().expect("ok");
        assert_eq!(v, json!({}));
    }

    #[test]
    fn tools_list_returns_22_tools() {
        // v2.25.0：22 个工具（7 项目 + 9 任务 + 5 备注 + 1 时间）
        // 历史变更：
        // - v2.13.3：新增 get_current_time 后 17 → 18
        // - v2.14.x：新增任务相关工具后 18 → 19
        // - v2.18.0：新增任务相关工具后 19 → 21（restore_task / purge_task 等）
        // - v2.25.0：新增 reorder_projects 后 21 → 22
        let v = tools_list().expect("ok");
        let arr = v["tools"].as_array().expect("array");
        assert_eq!(arr.len(), ToolRegistry::default().all().len());
        assert_eq!(arr.len(), 22, "应有 22 个工具（7 项目 + 9 任务 + 5 备注 + 1 时间）");

        // 第一个工具字段完整性
        let first = &arr[0];
        assert!(first["name"].is_string());
        assert!(first["description"].is_string());
        assert!(first["inputSchema"].is_object());
        assert_eq!(first["inputSchema"]["type"], "object");

        // v2.13.3 / T-3033-fix3：get_current_time 必须在 tools 列表中
        let names: Vec<&str> = arr.iter()
            .filter_map(|t| t["name"].as_str())
            .collect();
        assert!(names.contains(&"get_current_time"),
                "MCP tools/list 必须包含 get_current_time");
        // v2.25.0：reorder_projects 必须在 tools 列表中
        assert!(names.contains(&"reorder_projects"),
                "MCP tools/list 必须包含 reorder_projects");
    }

    #[test]
    fn parse_tools_call_params_missing_name() {
        let p = json!({});
        let r = parse_tools_call_params(&p);
        assert!(matches!(r, Err(McpError::InvalidParams(_))));
    }

    #[test]
    fn parse_tools_call_params_name_not_string() {
        let p = json!({ "name": 123 });
        let r = parse_tools_call_params(&p);
        assert!(matches!(r, Err(McpError::InvalidParams(_))));
    }

    #[test]
    fn parse_tools_call_params_with_arguments() {
        let p = json!({ "name": "list_projects", "arguments": { "foo": 1 } });
        let (name, args) = parse_tools_call_params(&p).expect("ok");
        assert_eq!(name, "list_projects");
        assert_eq!(args, json!({ "foo": 1 }));
    }

    #[test]
    fn parse_tools_call_params_default_empty_arguments() {
        let p = json!({ "name": "ping" });
        let (name, args) = parse_tools_call_params(&p).expect("ok");
        assert_eq!(name, "ping");
        assert_eq!(args, json!({}));
    }

    #[test]
    fn tool_error_result_is_structured_and_marked_error() {
        let v = tool_error_result("not_found", "任务不存在: t-1");
        assert_eq!(v["isError"], true);
        let text = v["content"][0]["text"].as_str().expect("text");
        let payload: Value = serde_json::from_str(text).expect("文本应为 JSON");
        assert_eq!(payload["code"], "not_found");
        assert_eq!(payload["message"], "任务不存在: t-1");
    }
}
