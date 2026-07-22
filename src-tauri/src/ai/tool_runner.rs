//! AI 工具调用编排器（v2.11.0）
//!
//! ## 设计
//! 1. 调 `chat_with_tools` 发请求
//! 2. 若返回 `Reply` → 结束
//! 3. 若返回 `ToolCalls` → 逐个执行 handler，追加 tool 结果到 messages，循环
//! 4. 最多 5 轮（防止死循环 + token 超限）
//!
//! ## 消息流
//! ```
//! [system] + [user] → LLM
//!   ↓ tool_calls: [create_task(...)]
//! [system] + [user] + [assistant(tool_calls)] + [tool(create_task_id, result)] → LLM
//!   ↓ final reply
//! [system] + [user] + [assistant(tool_calls)] + [tool] + [assistant(reply)] → DONE
//! ```
//!
//! ## 调用方
//! [`crate::commands::ai::ai_chat`]
//!
//! ## 测试
//! - `tool_runner` 集成测试（mock OpenAI 客户端 + mock tool handler）

use std::sync::Arc;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::AppHandle;

use sea_orm::DatabaseConnection;

use crate::ai::openai_compat::{ChatMessage, OpenAiCompat};
use crate::ai::tools::{ToolContext, ToolRegistry};
use crate::utils::error::{AppError, CmdResult};

/// 工具调用轮次上限（防止死循环 + token 超限）
pub const MAX_TOOL_ROUNDS: usize = 5;

/// 单次 AI chat 结果（v2.11.0）
///
/// 兼容 v2.10.0 旧返回（reply 字符串）+ 新增（tool_calls 详情 + usage）。
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolRunnerOutput {
    /// 最终 AI 回复（用户看到的）
    pub reply: String,
    /// 本次调用的工具清单（按执行顺序）
    pub tool_calls: Vec<ExecutedToolCall>,
    /// 轮次（1 = 一次完成；> 1 = 经过工具调用）
    pub rounds: usize,
    /// 模型名
    pub model: String,
    /// 供应商
    pub provider: String,
}

/// 一次工具调用执行的详细记录（用于 UI 展示 + 日志）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutedToolCall {
    pub id: String,
    pub name: String,
    pub args: Value,
    /// 执行结果（JSON 字符串，序列化后）
    pub result: String,
    /// 是否成功
    pub success: bool,
    /// 错误信息（仅失败时）
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// 主入口：循环执行 AI chat + 工具调用
///
/// ## 参数
/// - `db`：SeaORM 异步连接
/// - `data_dir`：Vada 数据目录
/// - `app`：Tauri AppHandle
/// - `client`：OpenAI 兼容客户端
/// - `messages`：完整对话历史（已含 system + 历史 user/assistant + 当前 user）
/// - `registry`：工具注册表
/// - `on_tool_executed`：每次工具执行后回调（用于流式进度反馈），可选
///
/// ## 返回
/// `ToolRunnerOutput`：含最终回复 + 工具调用详情
pub async fn run(
    db: Arc<DatabaseConnection>,
    data_dir: std::path::PathBuf,
    app: AppHandle,
    client: Arc<OpenAiCompat>,
    messages: Vec<ChatMessage>,
    registry: &ToolRegistry,
    mut on_tool_executed: Option<Box<dyn FnMut(&ExecutedToolCall) + Send>>,
) -> CmdResult<ToolRunnerOutput> {
    let ctx = ToolContext::new(db, data_dir, app);
    let mut messages = messages;
    let mut executed: Vec<ExecutedToolCall> = Vec::new();
    let mut round = 0;

    loop {
        round += 1;
        if round > MAX_TOOL_ROUNDS {
            return Err(AppError::Ai(format!(
                "AI 工具调用超过 {MAX_TOOL_ROUNDS} 轮上限，可能陷入死循环"
            )));
        }

        // 1. 调 LLM（带工具定义）
        let tool_functions: Vec<Value> = registry.all().iter().map(|t| t.to_openai_function()).collect();
        let result = client.chat_with_tools(&messages, &tool_functions).await?;

        match result {
            crate::ai::openai_compat::ChatResult::Reply(reply) => {
                return Ok(ToolRunnerOutput {
                    reply,
                    tool_calls: executed,
                    rounds: round,
                    model: client.provider.model.clone(),
                    provider: client.provider.name.clone(),
                });
            }
            crate::ai::openai_compat::ChatResult::ToolCalls(tool_calls) => {
                if tool_calls.is_empty() {
                    return Err(AppError::Ai("LLM 返回空 tool_calls 数组".to_string()));
                }

                // 2. 追加 assistant 消息（含 tool_calls）
                let assistant_msg = ChatMessage {
                    role: "assistant".to_string(),
                    content: String::new(),  // OpenAI: assistant 消息带 tool_calls 时 content 可空
                    tool_calls: Some(tool_calls.clone()),
                    tool_call_id: None,
                    name: None,
                };
                messages.push(assistant_msg);

                // 3. 逐个执行 tool
                for tc in &tool_calls {
                    let executed_call = execute_one_tool(&ctx, registry, tc).await;
                    // 通知进度
                    if let Some(cb) = on_tool_executed.as_mut() {
                        cb(&executed_call);
                    }
                    // 追加 tool result 消息
                    let tool_result_content = if executed_call.success {
                        executed_call.result.clone()
                    } else {
                        format!("{{\"error\":\"{}\"}}", executed_call.error.clone().unwrap_or_default())
                    };
                    messages.push(ChatMessage {
                        role: "tool".to_string(),
                        content: tool_result_content,
                        tool_calls: None,
                        tool_call_id: Some(executed_call.id.clone()),
                        name: Some(executed_call.name.clone()),
                    });
                    executed.push(executed_call);
                }

                // 4. 继续循环（让 LLM 拿到 tool 结果后回复）
            }
        }
    }
}

/// 执行单个工具调用
async fn execute_one_tool(ctx: &ToolContext, registry: &ToolRegistry, tc: &crate::ai::openai_compat::ToolCall) -> ExecutedToolCall {
    let name = tc.function.name.clone();
    let id = tc.id.clone();

    // 查找工具
    let tool = match registry.get(&name) {
        Some(t) => t,
        None => {
            return ExecutedToolCall {
                id,
                name: name.clone(),
                args: Value::Null,
                result: String::new(),
                success: false,
                error: Some(format!("未知工具: {name}")),
            };
        }
    };

    // 解析参数
    let args = match tc.function.parse_args() {
        Ok(v) => v,
        Err(e) => {
            return ExecutedToolCall {
                id,
                name,
                args: Value::Null,
                result: String::new(),
                success: false,
                error: Some(format!("参数解析失败: {e}")),
            };
        }
    };

    // 执行
    let tool_name = name.clone();
    let args_clone = args.clone();
    match tool.handler.execute(ctx, args).await {
        Ok(result_value) => ExecutedToolCall {
            id,
            name: tool_name,
            args: args_clone,
            result: serde_json::to_string(&result_value).unwrap_or_else(|_| "null".to_string()),
            success: true,
            error: None,
        },
        Err(e) => {
            tracing::warn!("工具 {} 执行失败: {e}", tool_name);
            ExecutedToolCall {
                id,
                name: tool_name,
                args: args_clone,
                result: String::new(),
                success: false,
                error: Some(e.to_string()),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn max_tool_rounds_is_5() {
        // 防回归：上限必须为 5
        assert_eq!(MAX_TOOL_ROUNDS, 5);
    }

    #[test]
    fn executed_tool_call_serializes_correctly() {
        let call = ExecutedToolCall {
            id: "call_123".to_string(),
            name: "create_task".to_string(),
            args: serde_json::json!({"title": "test"}),
            result: r#"{"id":"abc"}"#.to_string(),
            success: true,
            error: None,
        };
        let json = serde_json::to_string(&call).unwrap();
        assert!(json.contains("create_task"));
        assert!(!json.contains("error"));  // None 字段不序列化
    }

    #[test]
    fn tool_runner_output_serializes_correctly() {
        let output = ToolRunnerOutput {
            reply: "已创建任务".to_string(),
            tool_calls: vec![],
            rounds: 1,
            model: "gpt-4o-mini".to_string(),
            provider: "openai".to_string(),
        };
        let json = serde_json::to_string(&output).unwrap();
        assert!(json.contains("已创建任务"));
        assert!(json.contains("gpt-4o-mini"));
    }
}
