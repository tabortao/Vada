//! OpenAI 兼容协议客户端
//!
//! 支持任意 OpenAI 协议兼容的云端模型（DeepSeek / 通义千问 / 月之暗面 / 智谱等）

use std::pin::Pin;
use std::time::Duration;

use futures::sink::SinkExt;
use futures::stream::{Stream, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::ai::stream::{parse_sse_chunk, StreamDelta};
use crate::db::models::settings::{AiProvider, Settings};
use crate::utils::error::{AppError, CmdResult};

/// 消息
///
/// v2.11.0：增加 tool_calls / tool_call_id / name 字段，支持 function calling 协议
/// - `role = "assistant"` + `tool_calls` = LLM 请求调用工具
/// - `role = "tool"` + `tool_call_id` + `name` = 单个 tool 的执行结果
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String, // system | user | assistant | tool
    pub content: String,
    /// v2.11.0：仅 assistant 消息可能携带
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tool_calls: Option<Vec<ToolCall>>,
    /// v2.11.0：仅 tool 消息携带，对应 assistant.tool_calls[i].id
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub tool_call_id: Option<String>,
    /// v2.11.0：仅 tool 消息携带，对应工具名
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub name: Option<String>,
}

impl ChatMessage {
    /// v2.11.0：便捷构造函数（仅 role + content，其他字段 None）
    pub fn new(role: impl Into<String>, content: impl Into<String>) -> Self {
        Self {
            role: role.into(),
            content: content.into(),
            tool_calls: None,
            tool_call_id: None,
            name: None,
        }
    }
}

/// Chat completion 请求体
#[derive(Debug, Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    messages: &'a [ChatMessage],
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f32>,
    stream: bool,
    /// v2.11.0：工具定义列表（OpenAI function calling 标准格式）
    #[serde(skip_serializing_if = "Option::is_none")]
    tools: Option<&'a [Value]>,
}

/// Chat completion 响应（v2.11.0：同时支持普通 reply + tool_calls）
#[derive(Debug, Deserialize)]
struct ChatResponse {
    choices: Vec<Choice>,
}

#[derive(Debug, Deserialize)]
struct Choice {
    message: ChoiceMessage,
}

#[derive(Debug, Deserialize)]
struct ChoiceMessage {
    #[serde(default)]
    content: Option<String>,
    /// v2.11.0：LLM 决定调用工具时携带
    #[serde(default)]
    tool_calls: Option<Vec<ToolCall>>,
}

/// v2.11.0：OpenAI 标准工具调用结构
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCall {
    pub id: String,
    #[serde(rename = "type", default = "default_type")]
    pub call_type: String,
    pub function: ToolCallFunction,
}

fn default_type() -> String {
    "function".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCallFunction {
    pub name: String,
    pub arguments: String,
}

impl ToolCallFunction {
    /// 解析 arguments 字符串为 JSON Value
    pub fn parse_args(&self) -> Result<Value, serde_json::Error> {
        serde_json::from_str(&self.arguments)
    }
}

/// v2.11.0：chat 结果（普通回复或工具调用）
#[derive(Debug, Clone)]
pub enum ChatResult {
    /// LLM 直接给出最终回复
    Reply(String),
    /// LLM 请求调用 1+ 个工具
    ToolCalls(Vec<ToolCall>),
}

#[derive(Debug, Deserialize)]
struct ApiError {
    error: ApiErrorBody,
}

#[derive(Debug, Deserialize)]
struct ApiErrorBody {
    message: String,
}

/// OpenAI 兼容客户端
pub struct OpenAiCompat {
    pub provider: AiProvider,
    client: reqwest::Client,
}

impl OpenAiCompat {
    pub fn new(provider: AiProvider) -> CmdResult<Self> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .user_agent("Vada/0.1")
            .build()
            .map_err(|e| AppError::Ai(format!("创建 HTTP 客户端失败: {e}")))?;
        Ok(Self { provider, client })
    }

    /// 简单同步对话
    pub async fn chat(&self, messages: Vec<ChatMessage>) -> CmdResult<String> {
        match self.chat_with_tools(&messages, &[]).await? {
            ChatResult::Reply(s) => Ok(s),
            ChatResult::ToolCalls(tcs) => Err(AppError::Ai(format!(
                "AI 决定调用工具但 chat() 不支持工具调用：{} 个工具（请用 chat_with_tools）",
                tcs.len()
            ))),
        }
    }

    /// v2.11.0：带工具调用的对话
    ///
    /// - `tools` 为 OpenAI function 格式数组（空 = 不传 tools 字段）
    /// - 返回 `Reply` 表示 LLM 直接给出最终回复
    /// - 返回 `ToolCalls` 表示 LLM 请求调用 1+ 个工具（由调用方执行后再循环）
    pub async fn chat_with_tools(
        &self,
        messages: &[ChatMessage],
        tools: &[Value],
    ) -> CmdResult<ChatResult> {
        let url = format!("{}/chat/completions", self.provider.base_url.trim_end_matches('/'));
        let tools_opt = if tools.is_empty() { None } else { Some(tools) };
        let req = ChatRequest {
            model: &self.provider.model,
            messages,
            temperature: Some(0.7),
            stream: false,
            tools: tools_opt,
        };

        tracing::debug!("AI 请求: {} (model={}, tools={})", url, self.provider.model, tools.len());

        let resp = self
            .client
            .post(&url)
            .bearer_auth(&self.provider.api_key)
            .json(&req)
            .send()
            .await?;

        let status = resp.status();
        let text = resp.text().await?;

        if !status.is_success() {
            if let Ok(err) = serde_json::from_str::<ApiError>(&text) {
                return Err(AppError::Ai(format!(
                    "AI 接口返回 {}：{}",
                    status, err.error.message
                )));
            }
            return Err(AppError::Ai(format!("AI 接口返回 {status}：{text}")));
        }

        let parsed: ChatResponse = serde_json::from_str(&text)
            .map_err(|e| AppError::Ai(format!("AI 响应解析失败: {e}; body={text}")))?;
        let choice = parsed
            .choices
            .into_iter()
            .next()
            .ok_or_else(|| AppError::Ai("AI 响应为空（无 choices）".to_string()))?;

        // v2.11.0：优先判断 tool_calls
        if let Some(tcs) = choice.message.tool_calls {
            if !tcs.is_empty() {
                return Ok(ChatResult::ToolCalls(tcs));
            }
        }

        // 普通回复
        let content = choice
            .message
            .content
            .ok_or_else(|| AppError::Ai("AI 响应 content 为空".to_string()))?;
        Ok(ChatResult::Reply(content))
    }

    /// v2.26.0 / T-3093-3：流式对话（SSE 解析）
    ///
    /// - 返回 `Stream<Item = Result<StreamDelta>>`：每个 delta 是单次 SSE 帧解析结果
    /// - 首次真正写 `stream: true`（之前 `chat_with_tools` 是 `stream: false`）
    /// - 后台 spawn 到**当前 tokio runtime**（GPUI 分支 / 2026-10-20：原为
    ///   `tauri::async_runtime::spawn`，现改为 `Handle::try_current()`——调用链
    ///   （command / tool_runner）始终在业务 runtime 上 poll，必然有 runtime 上下文）
    /// - 通过 `futures::channel::mpsc` 桥接 spawn task 与 Stream 消费者
    /// - 调用方（`tool_runner::run_stream`）拿到每个 delta 调 `on_event` 推到前端
    /// - 旧 `chat_with_tools` **保留**（`ai_extract_task` 等仍用同步完整 JSON）
    ///
    /// ## 错误处理
    /// - 无 runtime 上下文 → 记录 error 并返回空流（与序列化失败同模式）
    /// - 网络错误 → 流式返回 `Err`，调用方应通过 `AiStreamEvent::Error` 通知前端
    /// - HTTP 非 2xx → 返回 `Err`（含响应体）
    /// - SSE 帧非法 JSON → 单帧 warn + 跳过（[`parse_sse_chunk`] 内已容错）
    pub fn chat_stream<'a>(
        &'a self,
        messages: &'a [ChatMessage],
        tools: &'a [Value],
    ) -> Pin<Box<dyn Stream<Item = Result<StreamDelta, AppError>> + Send + 'a>> {
        let url = format!("{}/chat/completions", self.provider.base_url.trim_end_matches('/'));
        let tools_opt: Option<&'a [Value]> = if tools.is_empty() { None } else { Some(tools) };
        let req = ChatRequest {
            model: &self.provider.model,
            messages,
            temperature: Some(0.7),
            stream: true,
            tools: tools_opt,
        };

        tracing::debug!(
            "AI 流式请求: {} (model={}, tools={})",
            url,
            self.provider.model,
            tools.len()
        );

        // 在 spawn 之前序列化 body：避免 `req`（借用 `&'a self`）跨 `'static` 闭包
        // 失败时直接返回空流（不会发任何请求）
        let body = match serde_json::to_vec(&req) {
            Ok(b) => b,
            Err(e) => {
                tracing::error!("AI 流式请求体序列化失败: {e}");
                let (tx, rx) = futures::channel::mpsc::channel::<Result<StreamDelta, AppError>>(1);
                drop(tx); // 立即关闭 → rx.next() 立即返回 None
                return Box::pin(rx);
            }
        };

        // 桥接 spawn task → Stream
        let (mut tx, rx) = futures::channel::mpsc::channel::<Result<StreamDelta, AppError>>(32);
        let bearer = self.provider.api_key.clone();
        let client = self.client.clone();

        // GPUI 分支：spawn 到当前 tokio runtime（见函数注释）；无上下文则返回空流
        let spawn_handle = match tokio::runtime::Handle::try_current() {
            Ok(h) => h,
            Err(e) => {
                tracing::error!("chat_stream 缺少 tokio runtime 上下文，无法发起流式请求: {e}");
                let (tx, rx) = futures::channel::mpsc::channel::<Result<StreamDelta, AppError>>(1);
                drop(tx); // 立即关闭 → rx.next() 立即返回 None
                return Box::pin(rx);
            }
        };

        spawn_handle.spawn(async move {
            // 1. 发请求（body 已 owned，闭包内无借用）
            let resp = match client
                .post(&url)
                .bearer_auth(&bearer)
                .body(body)
                .header("Content-Type", "application/json")
                .send()
                .await
            {
                Ok(r) => r,
                Err(e) => {
                    let _ = tx
                        .send(Err(AppError::Ai(format!("AI 流式请求失败: {e}"))))
                        .await;
                    return;
                }
            };

            // 2. 状态检查（非 2xx → 返回错误响应体）
            let status = resp.status();
            if !status.is_success() {
                let text = resp.text().await.unwrap_or_default();
                let err = if let Ok(parsed) = serde_json::from_str::<ApiError>(&text) {
                    AppError::Ai(format!("AI 流式接口返回 {status}：{}", parsed.error.message))
                } else {
                    AppError::Ai(format!("AI 流式接口返回 {status}：{text}"))
                };
                let _ = tx.send(Err(err)).await;
                return;
            }

            // 3. 逐 chunk 读 + SSE 解析
            let mut buffer: Vec<u8> = Vec::new();
            let mut byte_stream = resp.bytes_stream();
            while let Some(chunk_res) = byte_stream.next().await {
                match chunk_res {
                    Ok(bytes) => {
                        buffer.extend_from_slice(&bytes);
                        let (deltas, remaining) = parse_sse_chunk(&buffer);
                        buffer = remaining;
                        for d in deltas {
                            // 若消费者已 drop（前端取消），提前返回避免无谓 IO
                            if tx.send(Ok(d)).await.is_err() {
                                return;
                            }
                        }
                    }
                    Err(e) => {
                        let _ = tx
                            .send(Err(AppError::Ai(format!("AI 流式读取失败: {e}"))))
                            .await;
                        return;
                    }
                }
            }
            // 流自然结束：mpsc 会在 task 退出时自动 close → rx 收到 None
        });

        Box::pin(rx)
    }

    /// 测试连接
    pub async fn test(&self) -> CmdResult<String> {
        let messages = vec![ChatMessage {
            role: "user".to_string(),
            content: "请用一句话回复 \"Vada 连接成功\"".to_string(),
            tool_calls: None,
            tool_call_id: None,
            name: None,
        }];
        self.chat(messages).await
    }
}

/// 从设置构造当前激活的客户端
pub fn build_from_settings(settings: &Settings) -> CmdResult<OpenAiCompat> {
    if settings.ai_privacy_mode {
        return Err(AppError::Ai("当前处于 AI 隐私模式（仅本地规则）".to_string()));
    }
    let active_name = settings
        .active_ai
        .as_ref()
        .ok_or_else(|| AppError::Ai("未配置激活的 AI 供应商".to_string()))?;
    let provider = settings
        .ai_providers
        .iter()
        .find(|p| p.name == *active_name && p.enabled)
        .ok_or_else(|| AppError::Ai(format!("未找到激活的 AI 供应商：{active_name}")))?
        .clone();
    OpenAiCompat::new(provider)
}

// ============================================================================
// 单元测试 / wiremock 集成测试（v2.26.0 / T-3093-3）
// ============================================================================
//
// - 3 个 wiremock 集成测试覆盖：成功流式 / 401 错误 / 工具调用
// - 使用 wiremock 启动本地 HTTP mock server（无需真实网络）
// - mock server 直接返回 OpenAI 兼容 SSE 字节流
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use futures::StreamExt;
    use wiremock::matchers::{method, path};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    /// 构造测试用 OpenAiCompat（base_url 指向 wiremock）
    fn test_client(base_url: String) -> OpenAiCompat {
        let provider = AiProvider {
            name: "test".to_string(),
            enabled: true,
            base_url,
            api_key: "test-key-123".to_string(),
            model: "gpt-4o-mini".to_string(),
        };
        OpenAiCompat::new(provider).expect("构造 OpenAiCompat 应成功")
    }

    /// 拼装 SSE 响应体（按 OpenAI 协议：每个事件以 \n\n 结束）
    fn sse_response(frames: Vec<&str>) -> String {
        let mut s = String::new();
        for f in frames {
            s.push_str(f);
            s.push_str("\n\n");
        }
        s.push_str("data: [DONE]\n\n");
        s
    }

    /// 1. 成功流式：5 帧 SSE → 拼出 "Hello, world!"
    #[tokio::test]
    async fn chat_stream_yields_text_deltas() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/chat/completions"))
            .respond_with(ResponseTemplate::new(200).set_body_string(sse_response(vec![
                r#"data: {"choices":[{"delta":{"content":"Hello"},"finish_reason":null}]}"#,
                r#"data: {"choices":[{"delta":{"content":", "},"finish_reason":null}]}"#,
                r#"data: {"choices":[{"delta":{"content":"world"},"finish_reason":null}]}"#,
                r#"data: {"choices":[{"delta":{"content":"!"},"finish_reason":null}]}"#,
                r#"data: {"choices":[{"delta":{},"finish_reason":"stop"}]}"#,
            ])))
            .mount(&server)
            .await;

        let client = test_client(server.uri());
        let messages = vec![ChatMessage::new("user", "hi")];
        let mut stream = client.chat_stream(&messages, &[]);

        let mut acc_content = String::new();
        let mut finish = None;
        while let Some(item) = stream.next().await {
            match item {
                Ok(d) => {
                    if let Some(c) = d.content_delta {
                        acc_content.push_str(&c);
                    }
                    if let Some(fr) = d.finish_reason {
                        finish = Some(fr);
                    }
                }
                Err(e) => panic!("不应有错误：{e}"),
            }
        }
        assert_eq!(acc_content, "Hello, world!");
        assert_eq!(finish.as_deref(), Some("stop"));
    }

    /// 2. 鉴权失败：401 → 第一个 delta 就是 Err
    #[tokio::test]
    async fn chat_stream_handles_401_error() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/chat/completions"))
            .respond_with(ResponseTemplate::new(401).set_body_string(
                r#"{"error":{"message":"Invalid API key"}}"#,
            ))
            .mount(&server)
            .await;

        let client = test_client(server.uri());
        let messages = vec![ChatMessage::new("user", "hi")];
        let mut stream = client.chat_stream(&messages, &[]);

        let first = stream.next().await.expect("应有 1 个 item");
        assert!(first.is_err(), "401 应返回 Err");
        let err_msg = format!("{}", first.unwrap_err());
        assert!(err_msg.contains("401"), "错误消息应含状态码：{err_msg}");
        assert!(err_msg.contains("Invalid API key"), "错误消息应含 API 错误体");
        // 流结束
        assert!(stream.next().await.is_none());
    }

    /// 3. 工具调用：1 个 tool_call 跨 3 个 delta 累积完整 args
    ///
    /// 为避免 raw string 边界陷阱（`"#`），用单字符增量构造 args：
    /// frame 2 = "1", frame 3 = "2", frame 4 = "3" → 累积 = "123"
    #[tokio::test]
    async fn chat_stream_handles_tool_calls() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/chat/completions"))
            .respond_with(ResponseTemplate::new(200).set_body_string(sse_response(vec![
                r##"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_x","function":{"name":"create_task","arguments":""}}]},"finish_reason":null}]}"##,
                r##"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"1"}}]},"finish_reason":null}]}"##,
                r##"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"2"}}]},"finish_reason":null}]}"##,
                r##"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"3"}}]},"finish_reason":null}]}"##,
                r##"data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}"##,
            ])))
            .mount(&server)
            .await;

        let client = test_client(server.uri());
        let messages = vec![ChatMessage::new("user", "create a task")];
        let mut stream = client.chat_stream(&messages, &[]);

        let mut tool_id: Option<String> = None;
        let mut tool_name: Option<String> = None;
        let mut tool_args = String::new();
        let mut finish = None;
        while let Some(item) = stream.next().await {
            match item {
                Ok(d) => {
                    for tc in d.tool_calls {
                        if let Some(id) = tc.id {
                            tool_id = Some(id);
                        }
                        if let Some(name) = tc.name {
                            tool_name = Some(name);
                        }
                        if let Some(args) = tc.arguments_delta {
                            tool_args.push_str(&args);
                        }
                    }
                    if let Some(fr) = d.finish_reason {
                        finish = Some(fr);
                    }
                }
                Err(e) => panic!("不应有错误：{e}"),
            }
        }
        assert_eq!(tool_id.as_deref(), Some("call_x"));
        assert_eq!(tool_name.as_deref(), Some("create_task"));
        assert_eq!(tool_args, "123");
        assert_eq!(finish.as_deref(), Some("tool_calls"));
    }
}
