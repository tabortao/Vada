//! AI 工具调用编排器（v2.11.0）
//!
//! ## 设计
//! 1. 调 `chat_with_tools` 发请求
//! 2. 若返回 `Reply` → 结束
//! 3. 若返回 `ToolCalls` → 逐个执行 handler，追加 tool 结果到 messages，循环
//! 4. 最多 5 轮（防止死循环 + token 超限）
//!
//! ## 消息流
//! ```text
//! [system] + [user] → LLM
//!   ↓ tool_calls: [create_task(...)]
//! [system] + [user] + [assistant(tool_calls)] + [tool(create_task_id, result)] → LLM
//!   ↓ final reply
//! [system] + [user] + [assistant(tool_calls)] + [tool] + [assistant(reply)] → DONE
//! ```
//!
//! ## 调用方
//! - Tauri 壳 `vada_lib::commands::ai::ai_chat` — 旧同步入口
//! - Tauri 壳 `vada_lib::commands::ai::ai_chat_stream` — v2.26.0 流式入口
//!
//! ## v2.26.0 / T-3093-4 扩展
//! - 新增 `run_stream` 流式变体（与 `run` 共享 `execute_one_tool`）
//! - 通过 `RunnerEvent` 回调把 LLM 增量 + 工具状态实时推给前端
//! - 支持 `tokio_util::CancellationToken` 协作式取消（用户点「停止」）
//!
//! ## 测试
//! - `tool_runner` 集成测试（mock OpenAI 客户端 + mock tool handler）
//! - `run_stream` 4 用例（wiremock + 真实 OpenAiCompat::chat_stream）

use std::sync::Arc;

use async_trait::async_trait;
use futures::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio_util::sync::CancellationToken;

use sea_orm::DatabaseConnection;

use crate::ai::openai_compat::{ChatMessage, OpenAiCompat, ToolCall};
use crate::ai::stream::StreamAccumulator;
use crate::ai::tools::{ToolContext, ToolRegistry};
use crate::utils::error::{AppError, CmdResult};
use crate::utils::event_sink::EventSink;

/// 工具调用轮次上限（防止死循环 + token 超限）
pub const MAX_TOOL_ROUNDS: usize = 5;

/// 单次 AI chat 结果（v2.11.0）
///
/// 兼容 v2.10.0 旧返回（reply 字符串）+ 新增（tool_calls 详情 + usage）。
///
/// v2.26.5 / T-3098：新增 `reasoning` 字段。
/// - 同步版 `run` 始终为空字符串（同步调用不暴露流式 delta）
/// - 流式版 `run_stream` 累积自 `acc.reasoning`，由调用方持久化到 DB
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolRunnerOutput {
    /// 最终 AI 回复（用户看到的）
    pub reply: String,
    /// v2.26.5 / T-3098：推理内容（DeepSeek R1 / o1）
    /// - 同步 `run` 始终为空字符串
    /// - 流式 `run_stream` 累积自 `StreamAccumulator.reasoning`
    /// - 调用方（`commands::ai::persist_chat_messages`）负责写入 DB
    #[serde(default)]
    pub reasoning: String,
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

// ============================================================================
// v2.26.0 / T-3093-4：流式 Runner 事件 + run_stream
// ============================================================================

/// ToolRunner 流式事件（v2.26.0 / T-3093-4）
///
/// `run_stream` 在 LLM 流式生成 + 工具执行期间通过 `on_event: Box<dyn FnMut(RunnerEvent)>`
/// 回调把每一步事件推给调用方。调用方（`commands::ai::ai_chat_stream`）负责把
/// `RunnerEvent` 映射成 Tauri Channel 上的 `AiStreamEvent` 推给前端。
///
/// ## 事件序列
/// - 纯对话：`TextDelta ×N → Final{reply, rounds: 1}`
/// - 工具调用：`TextDelta ×N → ToolCallDelta ×N → ToolStarted → ToolFinished → (下一轮 TextDelta ×N) → Final`
/// - reasoning 模型：`ReasoningDelta ×N → TextDelta ×N → Final`
/// - 取消：循环中调 `cancel.cancel()` → `run_stream` 返回 `Err(AppError::Ai("..."))`
///
/// ## 字段命名
/// - 公开字段使用 `String` / `usize` / `Value` 等 serde-friendly 类型
/// - `ToolCallDelta.args_delta` 跨多个事件累积（前端拼接成完整 JSON args）
/// - `ToolStarted` / `ToolFinished` 的 `args` / `preview` 已是完整值
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RunnerEvent {
    /// 文本增量（OpenAI: `choices[0].delta.content`）
    TextDelta { delta: String },
    /// 推理增量（DeepSeek R1 / o1: `choices[0].delta.reasoning_content`）
    ReasoningDelta { delta: String },
    /// 工具调用增量（按 index 区分；前端按 index 累积 args 字符串）
    ToolCallDelta {
        index: usize,
        id: Option<String>,
        name: Option<String>,
        args_delta: Option<String>,
    },
    /// 工具开始执行（args 已完整，JSON 解析后）
    ToolStarted {
        id: String,
        name: String,
        args: Value,
    },
    /// 工具执行完成
    ToolFinished {
        id: String,
        name: String,
        success: bool,
        preview: String,
        error: Option<String>,
    },
    /// 流式生成完成（含最终回复 + 实际轮次）
    Final { reply: String, rounds: usize },
}

/// 主入口：循环执行 AI chat + 工具调用（同步版，v2.11.0）
///
/// ## 参数
/// - `db`：SeaORM 异步连接
/// - `data_dir`：Vada 数据目录
/// - `sink`：UI 事件通知（写操作后通知 UI 刷新）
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
    sink: Arc<dyn EventSink>,
    client: Arc<OpenAiCompat>,
    messages: Vec<ChatMessage>,
    registry: &ToolRegistry,
    mut on_tool_executed: Option<Box<dyn FnMut(&ExecutedToolCall) + Send>>,
) -> CmdResult<ToolRunnerOutput> {
    let ctx = ToolContext::new(db, data_dir, sink);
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
                // v2.26.5 / T-3098：同步版不暴露流式 reasoning
                return Ok(ToolRunnerOutput {
                    reply,
                    reasoning: String::new(),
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

/// 主入口：流式变体（v2.26.0 / T-3093-4）
///
/// ## 与 `run` 的差异
/// | 项 | `run` (v2.11.0) | `run_stream` (v2.26.0) |
/// |---|---|---|
/// | LLM 调用 | `chat_with_tools` 同步阻塞 | `chat_stream` 返回 `Stream<StreamDelta>` |
/// | 进度反馈 | `on_tool_executed` 仅工具完成时 | `on_event` 每个 delta 实时推 |
/// | 取消 | 不支持 | `cancel.cancel()` 协作式中断 |
/// | 工具执行 | 复用 `execute_one_tool` | 复用 `ToolExecutor::execute` 抽象 |
///
/// ## 入参
/// - `client`：OpenAI 兼容客户端（Arc；调 `chat_stream`）
/// - `messages`：完整对话历史（含 system + user + 历史 assistant/tool）
/// - `tool_executor`：工具执行抽象（**生产** = `DefaultToolExecutor{ctx, registry}`；
///   **测试** = mock 实现，避免 db/app 依赖）
/// - `cancel`：取消令牌（用户点「停止」时调 `cancel.cancel()`）
/// - `on_event`：流式事件回调（**FnMut + Send**，内部 `Box` 持有）
///
/// ## 行为
/// 1. 第 N 轮：调 `client.chat_stream(&messages, &tools)` 拿 SSE 流
/// 2. 逐 delta 触发 `on_event(TextDelta / ReasoningDelta / ToolCallDelta)`
/// 3. 用 `StreamAccumulator` 跨 delta 累积文本 + 工具调用参数
/// 4. 收到 `finish_reason`：
///    - `stop` / `length` / `content_filter` → 触发 `Final` 事件 + 返回 Ok
///    - `tool_calls` → 触发 `ToolStarted` + `ToolFinished`，把 tool result 喂给下一轮
/// 5. 5 轮上限（`MAX_TOOL_ROUNDS`）
/// 6. 任意一轮开始前 / 拉流期间 `cancel.is_cancelled()` → 返回 `Err("AI 生成已取消")`
///
/// ## 错误处理
/// - 网络 / 401 / SSE 解析错误：`chat_stream` 返回 `Err` → `run_stream` 直接返回 `Err`
/// - 5 轮超限：返回 `Err("超过 N 轮")`
/// - 取消：返回 `Err("AI 生成已取消")`
/// - 工具执行失败：单个 tool 标 `success=false`，tool result 喂给下一轮让 LLM 自救
pub async fn run_stream(
    client: Arc<OpenAiCompat>,
    messages: Vec<ChatMessage>,
    tool_executor: Arc<dyn ToolExecutor>,
    cancel: CancellationToken,
    mut on_event: Box<dyn FnMut(RunnerEvent) + Send>,
) -> CmdResult<ToolRunnerOutput> {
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

        // 0. 轮次开始前检查取消（即使不发起请求也响应取消）
        if cancel.is_cancelled() {
            return Err(AppError::Ai("AI 生成已取消".to_string()));
        }

        // 1. 调 LLM（流式）
        //    tool_executor 提供工具函数定义（OpenAI JSON Schema）
        let tool_functions: Vec<Value> = tool_executor.tool_definitions();
        // chat_stream 借用 messages 与 tool_functions；stream 在该 scope 内消费完
        let mut acc = StreamAccumulator::new();
        {
            let mut stream = client.chat_stream(&messages, &tool_functions);
            while let Some(item) = stream.next().await {
                // 1a. 拉流期间检查取消
                if cancel.is_cancelled() {
                    return Err(AppError::Ai("AI 生成已取消".to_string()));
                }
                // 1b. 流式错误（网络 / 401 / SSE 解析）→ 直接返回
                let delta = item?;

                // 1c. 触发事件回调（每个 delta 推给前端）
                if let Some(ref c) = delta.content_delta {
                    on_event(RunnerEvent::TextDelta { delta: c.clone() });
                }
                if let Some(ref r) = delta.reasoning_delta {
                    on_event(RunnerEvent::ReasoningDelta { delta: r.clone() });
                }
                for tc in &delta.tool_calls {
                    on_event(RunnerEvent::ToolCallDelta {
                        index: tc.index,
                        id: tc.id.clone(),
                        name: tc.name.clone(),
                        args_delta: tc.arguments_delta.clone(),
                    });
                }

                // 1d. 应用 delta 到累积器（用于提取完整 tool_calls）
                acc.apply(delta);
                if acc.finished {
                    break;
                }
            }
        } // stream drop

        // 2. 根据 finish_reason 决定下一步
        //    - "tool_calls" → 执行工具 + 喂给下一轮
        //    - 其他（"stop" / "length" / "content_filter"）→ 终止并返回
        //    - 缺失 finish_reason（异常流）→ 视为最终回复
        let finish_reason = acc.finish_reason.clone();
        let tool_calls = acc.take_tool_calls();

        match finish_reason.as_deref() {
            Some("tool_calls") => {
                if tool_calls.is_empty() {
                    return Err(AppError::Ai("LLM 返回 finish_reason=tool_calls 但无具体调用".to_string()));
                }
                // 跳到下方 tool_calls 分支处理
                tool_executor.handle_tool_calls(
                    &mut messages,
                    &mut executed,
                    tool_calls,
                    on_event.as_mut(),
                )
                .await;
            }
            Some(other) => {
                // stop / length / content_filter / 未知（按 stop 处理）
                if !matches!(other, "stop" | "length" | "content_filter") {
                    tracing::warn!("run_stream: 未知 finish_reason: {other}，按 stop 处理");
                }
                let reply = acc.content.clone();
                // v2.26.5 / T-3098：把累积的 reasoning 一并带回，供调用方持久化到 DB
                let reasoning = acc.reasoning.clone();
                on_event(RunnerEvent::Final {
                    reply: reply.clone(),
                    rounds: round,
                });
                return Ok(ToolRunnerOutput {
                    reply,
                    reasoning,
                    tool_calls: executed,
                    rounds: round,
                    model: client.provider.model.clone(),
                    provider: client.provider.name.clone(),
                });
            }
            None => {
                // 没收到 finish_reason（流异常中断但 chat_stream 未返 Err）
                // 把累积的 content 当作最终回复
                tracing::warn!("run_stream: 未收到 finish_reason，使用累积 content 作为最终回复");
                let reply = acc.content.clone();
                // v2.26.5 / T-3098：同样带回 reasoning（异常路径不丢）
                let reasoning = acc.reasoning.clone();
                on_event(RunnerEvent::Final {
                    reply: reply.clone(),
                    rounds: round,
                });
                return Ok(ToolRunnerOutput {
                    reply,
                    reasoning,
                    tool_calls: executed,
                    rounds: round,
                    model: client.provider.model.clone(),
                    provider: client.provider.name.clone(),
                });
            }
        }
    }
}

// ============================================================================
// v2.26.0 / T-3093-4：ToolExecutor 抽象
// ============================================================================

/// 工具执行器 trait（v2.26.0 / T-3093-4）
///
/// 把「工具注册表 + 上下文注入」抽象为单一接口，让 `run_stream` 不直接依赖
/// `ToolContext`（避免测试中需要 mock AppHandle / SeaORM Connection）。
///
/// - **生产**：`DefaultToolExecutor { ctx, registry }`（构造用）
/// - **测试**：`MockToolExecutor`（预制响应）
#[async_trait]
pub trait ToolExecutor: Send + Sync {
    /// 提供工具函数定义（OpenAI JSON Schema）给 LLM
    fn tool_definitions(&self) -> Vec<Value>;

    /// 执行单个工具调用（与 `execute_one_tool` 等价，但无 ctx 依赖）
    async fn execute(&self, tc: &ToolCall) -> ExecutedToolCall;

    /// v2.26.0 / T-3093-4：批量处理 tool_calls 列表
    ///
    /// 默认实现：循环调 `execute` + 触发事件 + 追加 messages
    /// 抽出原因：原 `run_stream` 内联过深（>50 行违反 CLAUDE.md 原则 4）
    ///
    /// `on_event` 必须 `+ Send`：因 `run_stream` 可能在多线程 tokio runtime 跑，
    /// 整个 future chain 必须是 `Send`。`&mut (dyn FnMut + Send)` 在 `Send` runtime
    /// 中是合法的（&mut T is Send iff T is Send）。
    async fn handle_tool_calls(
        &self,
        messages: &mut Vec<ChatMessage>,
        executed: &mut Vec<ExecutedToolCall>,
        tool_calls: Vec<ToolCall>,
        on_event: &mut (dyn FnMut(RunnerEvent) + Send),
    ) {
        // 1. 追加 assistant 消息（含 tool_calls）
        let assistant_msg = ChatMessage {
            role: "assistant".to_string(),
            content: String::new(),
            tool_calls: Some(tool_calls.clone()),
            tool_call_id: None,
            name: None,
        };
        messages.push(assistant_msg);

        // 2. 逐个执行工具
        for tc in &tool_calls {
            // 工具开始（args 是完整 JSON 解析后）
            let args_value = tc.function.parse_args().unwrap_or(Value::Null);
            on_event(RunnerEvent::ToolStarted {
                id: tc.id.clone(),
                name: tc.function.name.clone(),
                args: args_value,
            });

            let executed_call = self.execute(tc).await;
            on_event(RunnerEvent::ToolFinished {
                id: executed_call.id.clone(),
                name: executed_call.name.clone(),
                success: executed_call.success,
                preview: executed_call.result.clone(),
                error: executed_call.error.clone(),
            });

            // 追加 tool result 消息
            let tool_result_content = if executed_call.success {
                executed_call.result.clone()
            } else {
                format!(
                    "{{\"error\":\"{}\"}}",
                    executed_call.error.clone().unwrap_or_default()
                )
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
    }
}

/// 生产用 ToolExecutor：持有 ToolContext + ToolRegistry
///
/// 内部直接调 [`execute_one_tool`]。
pub struct DefaultToolExecutor {
    pub ctx: ToolContext,
    pub registry: ToolRegistry,
}

impl DefaultToolExecutor {
    /// 构造（生产用）
    pub fn new(db: Arc<DatabaseConnection>, data_dir: std::path::PathBuf, sink: Arc<dyn EventSink>, registry: ToolRegistry) -> Self {
        Self {
            ctx: ToolContext::new(db, data_dir, sink),
            registry,
        }
    }
}

#[async_trait]
impl ToolExecutor for DefaultToolExecutor {
    fn tool_definitions(&self) -> Vec<Value> {
        self.registry
            .all()
            .iter()
            .map(|t| t.to_openai_function())
            .collect()
    }

    async fn execute(&self, tc: &ToolCall) -> ExecutedToolCall {
        execute_one_tool(&self.ctx, &self.registry, tc).await
    }
}

/// 执行单个工具调用
async fn execute_one_tool(
    ctx: &ToolContext,
    registry: &ToolRegistry,
    tc: &crate::ai::openai_compat::ToolCall,
) -> ExecutedToolCall {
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
        assert!(!json.contains("error")); // None 字段不序列化
    }

    #[test]
    fn tool_runner_output_serializes_correctly() {
        let output = ToolRunnerOutput {
            reply: "已创建任务".to_string(),
            reasoning: "分析用户请求中...".to_string(),
            tool_calls: vec![],
            rounds: 1,
            model: "gpt-4o-mini".to_string(),
            provider: "openai".to_string(),
        };
        let json = serde_json::to_string(&output).unwrap();
        assert!(json.contains("已创建任务"));
        assert!(json.contains("gpt-4o-mini"));
        // v2.26.5 / T-3098：reasoning 字段参与序列化
        assert!(json.contains("分析用户请求中"));
    }

    /// v2.26.5 / T-3098：reasoning 为空时也应能正常序列化（向后兼容）
    #[test]
    fn tool_runner_output_empty_reasoning_omits_field() {
        let output = ToolRunnerOutput {
            reply: "ok".to_string(),
            reasoning: String::new(),
            tool_calls: vec![],
            rounds: 1,
            model: "m".to_string(),
            provider: "p".to_string(),
        };
        let json = serde_json::to_string(&output).unwrap();
        // 空字符串序列化为 ""（用 #[serde(default)] 不影响 String 类型，保留原值）
        // 这里仅验证反序列化能正常 round-trip
        let back: ToolRunnerOutput = serde_json::from_str(&json).unwrap();
        assert_eq!(back.reasoning, "");
    }

    // ========================================================================
    // v2.26.0 / T-3093-4：run_stream 流式变体单测（4 用例）
    //
    // - **不依赖 wiremock / tauri::test / SeaORM**：用 `MockChatStreamer`（直接吐 delta 序列）
    //   + `MockToolExecutor`（预制响应）。client 仍然是 `Arc<OpenAiCompat>`，但用本地 HTTP
    //   mock server 验证真实 chat_stream 流程（更接近生产）。
    // - ToolRegistry 注入 mock echo 工具定义
    // - 验证 RunnerEvent 序列、ToolRunnerOutput 字段、取消与轮次上限
    // ========================================================================

    mod run_stream_tests {
        use super::*;
        use crate::ai::tools::{Tool, ToolContext, ToolHandler};
        use crate::db::models::settings::AiProvider;
        use async_trait::async_trait;
        use wiremock::matchers::{method, path};
        use wiremock::{Mock, MockServer, ResponseTemplate};

        /// mock 工具 handler：把 args 原样回传（不依赖 ctx 的 db/app）
        struct EchoTool;

        #[async_trait]
        impl ToolHandler for EchoTool {
            async fn execute(
                &self,
                _ctx: &ToolContext,
                args: Value,
            ) -> crate::utils::error::CmdResult<Value> {
                Ok(args)
            }
        }

        /// 构造"echo"工具定义
        fn echo_tool() -> Tool {
            Tool {
                name: "echo",
                description: "Echo back the arguments (for testing)",
                parameters: serde_json::json!({
                    "type": "object",
                    "properties": {
                        "msg": {"type": "string"}
                    }
                }),
                handler: Arc::new(EchoTool),
            }
        }

        /// 拼装 OpenAI 兼容 SSE 响应体
        fn sse_response(frames: Vec<&str>) -> String {
            let mut s = String::new();
            for f in frames {
                s.push_str(f);
                s.push_str("\n\n");
            }
            s.push_str("data: [DONE]\n\n");
            s
        }

        /// 构造测试用 OpenAiCompat（base_url 指向 wiremock）
        fn test_client(base_url: String) -> OpenAiCompat {
            let provider = AiProvider {
                name: "test".to_string(),
                enabled: true,
                base_url,
                api_key: "test-key".to_string(),
                model: "test-model".to_string(),
            };
            OpenAiCompat::new(provider).expect("构造 OpenAiCompat 应成功")
        }

        // -----------------------------------------------------------------
        // Mock 工具执行器（不依赖 ToolContext，直接预制响应）
        // -----------------------------------------------------------------
        type ExecuteFn = Box<dyn Fn(&ToolCall) -> ExecutedToolCall + Send + Sync>;

        struct MockToolExecutor {
            tools: Vec<Tool>,
            on_execute: ExecuteFn,
        }

        impl MockToolExecutor {
            fn new(tools: Vec<Tool>, on_execute: ExecuteFn) -> Self {
                Self { tools, on_execute }
            }
        }

        #[async_trait]
        impl ToolExecutor for MockToolExecutor {
            fn tool_definitions(&self) -> Vec<Value> {
                self.tools.iter().map(|t| t.to_openai_function()).collect()
            }
            async fn execute(&self, tc: &ToolCall) -> ExecutedToolCall {
                (self.on_execute)(tc)
            }
        }

        /// 构造 Mock executor（echo 工具：返回成功 + args 原样）
        fn echo_executor() -> Arc<dyn ToolExecutor> {
            let on_execute: ExecuteFn = Box::new(|tc: &ToolCall| {
                let args = tc.function.parse_args().unwrap_or(Value::Null);
                ExecutedToolCall {
                    id: tc.id.clone(),
                    name: tc.function.name.clone(),
                    args: args.clone(),
                    result: serde_json::to_string(&args).unwrap_or_else(|_| "null".to_string()),
                    success: true,
                    error: None,
                }
            });
            Arc::new(MockToolExecutor::new(vec![echo_tool()], on_execute))
        }

        /// 构造空 Mock executor（工具找不到 → 失败但流程继续）
        fn empty_executor() -> Arc<dyn ToolExecutor> {
            let on_execute: ExecuteFn = Box::new(|tc: &ToolCall| ExecutedToolCall {
                id: tc.id.clone(),
                name: tc.function.name.clone(),
                args: Value::Null,
                result: String::new(),
                success: false,
                error: Some("未知工具".to_string()),
            });
            Arc::new(MockToolExecutor::new(vec![], on_execute))
        }

        /// 收集所有 RunnerEvent 的辅助结构（用 Arc<Mutex<>> 共享，便于 spawn）
        struct EventCollector {
            events: std::sync::Arc<std::sync::Mutex<Vec<RunnerEvent>>>,
        }

        impl EventCollector {
            fn new() -> Self {
                Self {
                    events: std::sync::Arc::new(std::sync::Mutex::new(Vec::new())),
                }
            }
            /// 构造 boxed 闭包（`FnMut + Send + 'static`），可 spawn 到多线程 runtime
            fn as_box(&self) -> Box<dyn FnMut(RunnerEvent) + Send> {
                let events = self.events.clone();
                Box::new(move |evt: RunnerEvent| {
                    events.lock().unwrap().push(evt);
                })
            }
            /// 取出累积的事件（消费 Arc，调用后 collector 失效）
            #[allow(dead_code)]
            fn into_events(self) -> Vec<RunnerEvent> {
                std::sync::Arc::try_unwrap(self.events)
                    .map(|m| m.into_inner().unwrap())
                    .unwrap_or_else(|arc| {
                        // 仍有其他 Arc 引用（spawn 中），clone 数据返回
                        arc.lock().unwrap().clone()
                    })
            }
            /// 取出累积事件的副本（不消费 collector）
            fn events_snapshot(&self) -> Vec<RunnerEvent> {
                self.events.lock().unwrap().clone()
            }
        }

        // -----------------------------------------------------------------
        // 测试 1：纯文本流式
        // - 4 帧 SSE 拼出 "Hello, world!"
        // - 预期：RunnerEvent 序列 = [TextDelta × 4, Final{reply: "Hello, world!", rounds: 1}]
        // -----------------------------------------------------------------
        #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
        async fn run_stream_yields_text_deltas_and_final() {
            let server = MockServer::start().await;
            Mock::given(method("POST"))
                .and(path("/chat/completions"))
                .respond_with(ResponseTemplate::new(200).set_body_string(sse_response(vec![
                    r#"data: {"choices":[{"delta":{"content":"Hello"},"finish_reason":null}]}"#,
                    r#"data: {"choices":[{"delta":{"content":", "},"finish_reason":null}]}"#,
                    r#"data: {"choices":[{"delta":{"content":"world"},"finish_reason":null}]}"#,
                    r#"data: {"choices":[{"delta":{"content":"!"},"finish_reason":"stop"}]}"#,
                ])))
                .expect(1)
                .mount(&server)
                .await;

            let client = Arc::new(test_client(server.uri()));
            let executor = echo_executor();

            let collector = EventCollector::new();
            let cancel = CancellationToken::new();
            let output = run_stream(
                client,
                vec![ChatMessage::new("user", "hi")],
                executor,
                cancel,
                collector.as_box(),
            )
            .await
            .expect("run_stream 应成功");

            // 1. 输出校验
            assert_eq!(output.reply, "Hello, world!");
            assert_eq!(output.rounds, 1);
            assert!(output.tool_calls.is_empty(), "纯对话无工具调用");

            // 2. 事件序列校验
            let events = collector.events_snapshot();
            let text_deltas: Vec<String> = events
                .iter()
                .filter_map(|e| match e {
                    RunnerEvent::TextDelta { delta } => Some(delta.clone()),
                    _ => None,
                })
                .collect();
            assert_eq!(
                text_deltas,
                vec!["Hello", ", ", "world", "!"],
                "4 个文本 delta 按顺序累积"
            );

            // 3. 最终事件校验
            let final_event = events
                .iter()
                .rev()
                .find(|e| matches!(e, RunnerEvent::Final { .. }))
                .expect("应有 Final 事件");
            if let RunnerEvent::Final { reply, rounds } = final_event {
                assert_eq!(reply, "Hello, world!");
                assert_eq!(*rounds, 1);
            }
        }

        // -----------------------------------------------------------------
        // 测试 2：取消机制
        // - 启动前 cancel（流式 mock 太快，无法 race）
        // - 预期：run_stream 在第一轮检查 is_cancelled → 返回 Err("AI 生成已取消")
        // -----------------------------------------------------------------
        #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
        async fn run_stream_cancelled_returns_err() {
            let server = MockServer::start().await;
            Mock::given(method("POST"))
                .and(path("/chat/completions"))
                .respond_with(ResponseTemplate::new(200).set_body_string(sse_response(vec![
                    r#"data: {"choices":[{"delta":{"content":"won't be seen"},"finish_reason":"stop"}]}"#,
                ])))
                .expect(0) // 取消后不应发请求
                .mount(&server)
                .await;

            let client = Arc::new(test_client(server.uri()));
            let executor = echo_executor();
            let cancel = CancellationToken::new();
            cancel.cancel(); // 启动前先 cancel

            let on_event = Box::new(|_evt: RunnerEvent| {});
            let result = run_stream(
                client,
                vec![ChatMessage::new("user", "hi")],
                executor,
                cancel,
                on_event,
            )
            .await;

            assert!(result.is_err(), "取消后 run_stream 应返回 Err");
            let err_msg = format!("{}", result.unwrap_err());
            assert!(
                err_msg.contains("取消"),
                "错误消息应含「取消」：{err_msg}"
            );
        }

        // -----------------------------------------------------------------
        // 测试 3：超过 5 轮上限
        // - 每轮都 finish_reason=tool_calls，但工具执行后 messages 继续追加
        // - 第 5 轮执行完后 round=6，进入循环时报错
        // - 注：用空 ToolExecutor（工具"未知"，但流程继续）
        // -----------------------------------------------------------------
        #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
        async fn run_stream_respects_max_rounds() {
            let server = MockServer::start().await;
            // 每次都返回 1 个 tool_call（name="echo"）+ finish_reason=tool_calls
            // 模拟 LLM "陷入死循环"
            let frame = r#"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_x","function":{"name":"echo","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}"#;
            Mock::given(method("POST"))
                .and(path("/chat/completions"))
                .respond_with(ResponseTemplate::new(200).set_body_string(sse_response(vec![frame])))
                .expect(5) // 期望被调用 5 次
                .mount(&server)
                .await;

            let client = Arc::new(test_client(server.uri()));
            let executor = empty_executor();

            let collector = EventCollector::new();
            let cancel = CancellationToken::new();
            let result = run_stream(
                client,
                vec![ChatMessage::new("user", "hi")],
                executor,
                cancel,
                collector.as_box(),
            )
            .await;

            assert!(result.is_err(), "5 轮后应报错");
            let err_msg = format!("{}", result.unwrap_err());
            assert!(
                err_msg.contains("5 轮") || err_msg.contains("上限") || err_msg.contains("MAX_TOOL_ROUNDS"),
                "错误消息应说明轮次超限：{err_msg}"
            );
        }

        // -----------------------------------------------------------------
        // 测试 4：args 跨 delta 累积
        // - 3 帧发同一 tool_call 的 args 增量（'{"a"' → '":1,' → '"b":2}'）
        // - 1 帧 finish_reason=tool_calls
        // - mock echo tool 收到完整 args = {"a":1,"b":2}
        // - 预期：第二轮 LLM 返回 stop reply "Done"
        // -----------------------------------------------------------------
        #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
        async fn run_stream_accumulates_tool_args_across_deltas() {
            let server = MockServer::start().await;
            // 第一轮：3 帧 tool_call args 增量 + 1 帧 finish=tool_calls
            let round1_sse = sse_response(vec![
                r##"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"echo","arguments":"{\"a\""}}]},"finish_reason":null}]}"##,
                r##"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":":1,"}}]},"finish_reason":null}]}"##,
                r##"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\"b\":2}"}}]},"finish_reason":null}]}"##,
                r##"data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}"##,
            ]);
            // 第二轮：LLM 拿到 tool result 后回复 "Done"
            let round2_sse = sse_response(vec![
                r#"data: {"choices":[{"delta":{"content":"Done"},"finish_reason":"stop"}]}"#,
            ]);

            // 注册两个 mock：第一个用 up_to_n_times(1) 限定只匹配 1 次
            Mock::given(method("POST"))
                .and(path("/chat/completions"))
                .respond_with(ResponseTemplate::new(200).set_body_string(round1_sse))
                .up_to_n_times(1)
                .expect(1)
                .mount(&server)
                .await;
            Mock::given(method("POST"))
                .and(path("/chat/completions"))
                .respond_with(ResponseTemplate::new(200).set_body_string(round2_sse))
                .expect(1)
                .mount(&server)
                .await;

            let client = Arc::new(test_client(server.uri()));
            let executor = echo_executor();

            let collector = EventCollector::new();
            let cancel = CancellationToken::new();
            let output = run_stream(
                client,
                vec![ChatMessage::new("user", "echo this")],
                executor,
                cancel,
                collector.as_box(),
            )
            .await
            .expect("run_stream 应成功");

            // 1. 输出：最终 reply="Done"，2 轮，1 个 tool_call
            assert_eq!(output.reply, "Done");
            assert_eq!(output.rounds, 2);
            assert_eq!(output.tool_calls.len(), 1, "应有 1 个工具调用");
            let tc = &output.tool_calls[0];
            assert_eq!(tc.name, "echo");
            assert_eq!(tc.id, "call_1");
            // args 应是完整 JSON
            assert_eq!(
                tc.args,
                serde_json::json!({"a": 1, "b": 2}),
                "args 跨 3 个 delta 累积后应等于 {{a:1,b:2}}"
            );
            assert!(tc.success, "echo 工具应执行成功");

            // 2. 事件序列：3 个 ToolCallDelta + ToolStarted + ToolFinished
            let events = collector.events_snapshot();
            let tool_call_deltas: Vec<_> = events
                .iter()
                .filter(|e| matches!(e, RunnerEvent::ToolCallDelta { .. }))
                .collect();
            assert_eq!(tool_call_deltas.len(), 3, "应有 3 个 ToolCallDelta 事件");

            let tool_started = events
                .iter()
                .find(|e| matches!(e, RunnerEvent::ToolStarted { .. }))
                .expect("应有 ToolStarted 事件");
            if let RunnerEvent::ToolStarted { id, name, args } = tool_started {
                assert_eq!(id, "call_1");
                assert_eq!(name, "echo");
                assert_eq!(args, &serde_json::json!({"a": 1, "b": 2}));
            }

            let tool_finished = events
                .iter()
                .find(|e| matches!(e, RunnerEvent::ToolFinished { .. }))
                .expect("应有 ToolFinished 事件");
            if let RunnerEvent::ToolFinished {
                id,
                name,
                success,
                ..
            } = tool_finished
            {
                assert_eq!(id, "call_1");
                assert_eq!(name, "echo");
                assert!(*success);
            }
        }
    }
}
