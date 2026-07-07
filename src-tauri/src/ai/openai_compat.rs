//! OpenAI 兼容协议客户端
//!
//! 支持任意 OpenAI 协议兼容的云端模型（DeepSeek / 通义千问 / 月之暗面 / 智谱等）

use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::db::models::settings::{AiProvider, Settings};
use crate::utils::error::{AppError, CmdResult};

/// 消息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String, // system | user | assistant
    pub content: String,
}

/// Chat completion 请求体
#[derive(Debug, Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    messages: &'a [ChatMessage],
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f32>,
    stream: bool,
}

/// Chat completion 响应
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
    content: String,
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
        let url = format!("{}/chat/completions", self.provider.base_url.trim_end_matches('/'));
        let req = ChatRequest {
            model: &self.provider.model,
            messages: &messages,
            temperature: Some(0.7),
            stream: false,
        };

        tracing::debug!("AI 请求: {} (model={})", url, self.provider.model);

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
            // 尝试解析错误体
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
        parsed
            .choices
            .into_iter()
            .next()
            .map(|c| c.message.content)
            .ok_or_else(|| AppError::Ai("AI 响应为空".to_string()))
    }

    /// 测试连接
    pub async fn test(&self) -> CmdResult<String> {
        let messages = vec![ChatMessage {
            role: "user".to_string(),
            content: "请用一句话回复 \"Vada 连接成功\"".to_string(),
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
