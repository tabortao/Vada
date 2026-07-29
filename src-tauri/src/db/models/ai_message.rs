//! AI 消息 DTO（v2.11.0 T-3005）
//!
//! 与前端 `types/ai.ts` 对齐：AI 对话消息的 CRUD 入参 / 返回值。
//!
//! 数据模型：
//! - `Message`           一条消息（DB 行映射）
//! - `MessageInput`      创建入参（用于 append_message）
//! - `MessageRole`       强类型角色（user/assistant/system/tool）
//! - `ToolCall`          工具调用结构（OpenAI 协议子集）

use serde::{Deserialize, Serialize};

use super::ai_conversation::MESSAGE_ROLES;

/// 消息角色枚举（提供编译期类型检查）
#[allow(dead_code)] // 仅作为公共 API 暴露给前端的强类型；DB 实际存 string
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum MessageRole {
    User,
    Assistant,
    System,
    Tool,
}

#[allow(dead_code)] // 公共 API 方法
impl MessageRole {
    pub fn as_str(&self) -> &'static str {
        match self {
            MessageRole::User => "user",
            MessageRole::Assistant => "assistant",
            MessageRole::System => "system",
            MessageRole::Tool => "tool",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "user" => Some(MessageRole::User),
            "assistant" => Some(MessageRole::Assistant),
            "system" => Some(MessageRole::System),
            "tool" => Some(MessageRole::Tool),
            _ => None,
        }
    }
}

impl std::str::FromStr for MessageRole {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::parse(s).ok_or_else(|| format!("未知 message role: {s}"))
    }
}

impl std::fmt::Display for MessageRole {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}

/// 工具调用 DTO（OpenAI function calling 子集）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ToolCall {
    /// 工具调用 ID（用于 assistant ↔ tool 配对）
    pub id: String,
    /// 类型（当前固定 "function"）
    #[serde(rename = "type", default = "default_type")]
    pub call_type: String,
    /// 函数信息
    pub function: ToolCallFunction,
}

fn default_type() -> String {
    "function".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ToolCallFunction {
    /// 函数名
    pub name: String,
    /// 参数（JSON 字符串）
    pub arguments: String,
}

/// 消息 DTO（与前端 `AiMessage` 对齐）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Message {
    pub id: String,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    /// 工具调用（解析后的结构，仅 assistant 含 tool_call 时）
    #[serde(default)]
    pub tool_calls: Option<Vec<ToolCall>>,
    pub tool_call_id: Option<String>,
    /// v2.26.5 / T-3098：推理内容（仅 assistant；DeepSeek R1 / o1）
    /// NULL = 无 reasoning 或 LLM 未生成
    #[serde(default)]
    pub reasoning: Option<String>,
    pub skill_trigger: Option<String>,
    pub created_at: String,
}

/// 创建消息入参
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessageInput {
    pub role: String,
    pub content: String,
    #[serde(default)]
    pub tool_calls: Option<Vec<ToolCall>>,
    #[serde(default)]
    pub tool_call_id: Option<String>,
    /// v2.26.5 / T-3098：推理内容（仅 assistant 消息使用）
    #[serde(default)]
    pub reasoning: Option<String>,
    #[serde(default)]
    pub skill_trigger: Option<String>,
}

/// 校验 message role 合法性
pub fn validate_role(role: &str) -> crate::utils::error::CmdResult<()> {
    if !MESSAGE_ROLES.contains(&role) {
        return Err(crate::utils::error::AppError::Invalid(format!(
            "未知 message role: {role}，可选: {MESSAGE_ROLES:?}"
        )));
    }
    Ok(())
}
