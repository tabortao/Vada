//! OpenAI 兼容协议客户端
//!
//! 支持任意 OpenAI 协议兼容的云端模型（DeepSeek / 通义千问 / 月之暗面 / 智谱等）

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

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
