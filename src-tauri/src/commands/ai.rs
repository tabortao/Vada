use serde::Deserialize;
use std::sync::Arc;
use tauri::ipc::Channel;
use tauri::State;
use tokio_util::sync::CancellationToken;

use vada_core::ai::openai_compat::{build_from_settings, ChatMessage, OpenAiCompat, ToolCall as OpenAiToolCall};
use vada_core::ai::placeholders::Placeholder;
use vada_core::ai::prompts::build_system_prompt_with_date;
// `ExecutedToolCall` 通过 `tool_runner::ExecutedToolCall` 限定路径使用（生产代码中
// `ChatOutput.tool_calls` 的类型），在 `#[cfg(test)]` 模块中通过 `use super::*;` 引用。
// 这里未限定路径使用，rustc 会报 unused_imports；保留以保持测试可读性，故加 allow。
#[allow(unused_imports)]
use vada_core::ai::tool_runner::{
    self, DefaultToolExecutor, ExecutedToolCall, RunnerEvent, ToolExecutor, ToolRunnerOutput,
};
use vada_core::ai::tools::ToolRegistry;
use vada_core::db::models::ai_message::{Message, MessageInput, ToolCall};
use vada_core::db::models::settings::Settings;
use vada_core::services::ai_conversation_service::AiConversationService;
use vada_core::services::ai_memory_service::AiMemoryService;
use vada_core::services::ai_skill_service::AiSkillService;
use vada_core::services::ai_soul_service::AiSoulService;
use vada_core::utils::error::{AppError, CmdResult};
use crate::AppState;

/// AI 聊天入参（v2.11.0 T-3005）
///
/// ## v2.11.0 T-3005 变化
/// - 新增 `conversation_id: Option<String>`：None = 创建新会话；Some = 继续已有会话
/// - 新增 `user_message: String`：本轮 user 输入（持久化用）
/// - `messages` 字段**保留向后兼容**：
///   - 若提供 conversation_id：忽略该字段，从 DB 加载历史
///   - 若 conversation_id = None：仍用前端传入的 messages（v2.10 旧行为）
///
/// ## v2.26.0 / T-3093-5 变化
/// - `ai_chat` / `ai_chat_stream` 共用此入参（流式版多 1 个 `on_event: Channel<AiStreamEvent>`）
#[derive(Debug, Deserialize)]
pub struct ChatInput {
    /// v2.10.0：消息历史（旧字段，向后兼容）
    #[serde(default)]
    pub messages: Vec<ChatMessage>,
    #[serde(default)]
    pub system: Option<String>,
    /// v2.11.0：是否启用工具调用（默认 true）
    ///
    /// - `true`：调 tool_runner，AI 可调用 12 个工具
    /// - `false`：调老 chat()，纯对话
    #[serde(default = "default_true")]
    pub enable_tools: bool,
    /// v2.11.0 T-3003：是否自动注入长期记忆（默认 true）
    ///
    /// - `true`：调 `ai_memory_service.build_context()`，把 top 20 条记忆拼到 system prompt
    /// - `false`：不注入
    #[serde(default = "default_true")]
    pub inject_memory: bool,
    /// v2.11.0 T-3003：是否自动注入灵魂三件套（默认 true）
    #[serde(default = "default_true")]
    pub inject_soul: bool,
    /// v2.11.0 T-3004：用户输入的技能触发词（默认 None）
    ///
    /// - `Some("/weekly")`：查找匹配 trigger 的技能，注入正文到 system prompt
    /// - `None`：不注入技能
    #[serde(default)]
    pub skill_trigger: Option<String>,
    /// v2.11.0 T-3005：会话 ID（None = 创建新会话）
    #[serde(default)]
    pub conversation_id: Option<String>,
    /// v2.11.0 T-3005：本轮 user 输入（持久化到会话）
    #[serde(default)]
    pub user_message: String,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatOutput {
    pub reply: String,
    pub model: String,
    pub provider: String,
    /// v2.11.0：本次调用的工具清单（按执行顺序）
    #[serde(default)]
    pub tool_calls: Vec<tool_runner::ExecutedToolCall>,
    /// v2.11.0：工具调用轮次
    #[serde(default)]
    pub rounds: usize,
    /// v2.11.0 T-3003：本次注入到 system prompt 的记忆数
    #[serde(default)]
    pub injected_memory_count: usize,
    /// v2.11.0 T-3004：本次注入的技能名（仅命中时）
    #[serde(default)]
    pub injected_skill_name: Option<String>,
    /// v2.11.0 T-3005：会话 ID（新建或复用）
    #[serde(default)]
    pub conversation_id: Option<String>,
    /// v2.11.0 T-3005：是否新建了会话
    #[serde(default)]
    pub conversation_created: bool,
}

// ============================================================================
// v2.26.0 / T-3093-5：流式事件定义（推到前端的强类型事件）
// ============================================================================

/// AI 流式事件（v2.26.0 / T-3093-5）
///
/// 通过 `tauri::ipc::Channel<AiStreamEvent>` 从后端推送到前端。序列对应 `RunnerEvent`：
///
/// 1. `Started`：发起流式（含 conversation_id / model / provider）
/// 2. `TextDelta ×N`：主回复增量（普通 LLM）
/// 3. `ReasoningDelta ×N`：推理增量（DeepSeek R1 / o1 等）
/// 4. `ToolCallDelta ×N`：工具调用参数跨 delta 累积（按 index 拼接）
/// 5. `ToolStarted`：单个工具开始（args 已完整 JSON）
/// 6. `ToolFinished`：单个工具完成（preview 为 result 截断）
/// 7. `Done`：正常完成（output 字段含 ChatOutput）
/// 8. `Aborted`：用户中途取消（tool_runner 返回 "AI 生成已取消"）
/// 9. `Error`：其他错误（401 / 网络 / 解析 / 5 轮上限）
///
/// ## 序列化约定
/// - `tag = "type"`：前端 `event.type` 判别分支
/// - `rename_all = "snake_case"`：变体名转 snake_case
/// - 关键字段用 `#[serde(rename = "xxx")]` 保持 camelCase（与 ChatOutput 一致）：
///   `conversationId` / `argsDelta`
#[derive(Debug, Clone, serde::Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum AiStreamEvent {
    /// 流式开始（首个事件，必发）
    Started {
        #[serde(rename = "conversationId")]
        conversation_id: String,
        model: String,
        provider: String,
    },
    /// 文本增量
    TextDelta { delta: String },
    /// 推理增量（DeepSeek R1 / o1）
    ReasoningDelta { delta: String },
    /// 工具调用增量（按 index 累积）
    ToolCallDelta {
        index: usize,
        id: Option<String>,
        name: Option<String>,
        #[serde(rename = "argsDelta")]
        arguments_delta: Option<String>,
    },
    /// 工具开始（args 完整 JSON）
    ToolStarted {
        id: String,
        name: String,
        args: serde_json::Value,
    },
    /// 工具完成
    ToolFinished {
        id: String,
        name: String,
        success: bool,
        preview: String,
        error: Option<String>,
    },
    /// 正常完成
    Done { output: ChatOutput },
    /// 用户中途取消
    Aborted,
    /// 错误
    Error { message: String, code: String },
}

/// RunnerEvent → AiStreamEvent 映射（v2.26.0 / T-3093-5）
///
/// 把 [`RunnerEvent`] 转换为前端能消费的 [`AiStreamEvent`]。
/// `Final` 事件**不在此映射**（由 `ai_chat_stream` 单独发 `Done` + 完整 `ChatOutput`）。
fn map_runner_event(evt: RunnerEvent) -> Option<AiStreamEvent> {
    match evt {
        RunnerEvent::TextDelta { delta } => Some(AiStreamEvent::TextDelta { delta }),
        RunnerEvent::ReasoningDelta { delta } => Some(AiStreamEvent::ReasoningDelta { delta }),
        RunnerEvent::ToolCallDelta {
            index,
            id,
            name,
            args_delta,
        } => Some(AiStreamEvent::ToolCallDelta {
            index,
            id,
            name,
            arguments_delta: args_delta,
        }),
        RunnerEvent::ToolStarted { id, name, args } => {
            Some(AiStreamEvent::ToolStarted { id, name, args })
        }
        RunnerEvent::ToolFinished {
            id,
            name,
            success,
            preview,
            error,
        } => Some(AiStreamEvent::ToolFinished {
            id,
            name,
            success,
            preview,
            error,
        }),
        // Final 事件不直接透传 — 由 ai_chat_stream 在 run_stream 返回后构造 Done{output}
        RunnerEvent::Final { .. } => None,
    }
}

// ============================================================================
// v2.26.0 / T-3093-5：公共上下文抽取（ai_chat / ai_chat_stream 共享）
// ============================================================================

/// 流式 chat 上下文（v2.26.0 / T-3093-5）
///
/// `build_chat_context` 的产物，包含拼装好的 LLM 调用参数 + 持久化元数据。
/// `ai_chat`（同步）和 `ai_chat_stream`（流式）共用，避免 200+ 行重复。
pub struct ChatContext {
    /// 拼装好的 LLM 消息（含 system + history + user_message）
    pub messages: Vec<ChatMessage>,
    /// OpenAI 兼容客户端
    pub client: Arc<OpenAiCompat>,
    /// 会话 ID（新建或复用）
    pub conversation_id: String,
    /// 是否新建了会话（true → 需要回填 system_snapshot）
    pub conversation_created: bool,
    /// 注入的长期记忆数
    pub injected_memory_count: usize,
    /// 注入的技能名
    pub injected_skill_name: Option<String>,
    /// 注入的长期记忆 ID（用于 use_count +1）
    pub injected_memory_ids: Vec<String>,
    /// 是否启用工具调用
    pub enable_tools: bool,
}

/// 拼装 LLM 调用的完整上下文（v2.26.0 / T-3093-5）
///
/// 提取自原 `ai_chat` 重复代码，被 `ai_chat` 和 `ai_chat_stream` 共享。
///
/// ## 流程
/// 1. 读 settings 构造 client
/// 2. 解析 conversation_id（None → 新建；Some 但找不到 → 新建）
/// 3. 从 DB 加载历史（或用前端 messages）
/// 4. 拼装 system prompt（base + soul + memory + skill）
/// 5. 拼装 messages（system + history + user）
/// 6. 首次创建时回填 system_snapshot
async fn build_chat_context(state: &AppState, input: &ChatInput) -> CmdResult<ChatContext> {
    let settings = state.settings.get().await?;
    let client = Arc::new(build_from_settings(&settings)?);
    let provider_name = client.provider.name.clone();

    // 1. 会话管理
    let conv_svc = AiConversationService::new(state.sea.clone());
    let (conversation_id, conversation_created) = match &input.conversation_id {
        Some(id) => match conv_svc.get(id).await {
            Ok(_) => (id.clone(), false),
            Err(_) => {
                let new_conv = conv_svc
                    .create(
                        vada_core::db::models::ai_conversation::ConversationInput::default(),
                        Some(&provider_name),
                    )
                    .await?;
                (new_conv.id, true)
            }
        },
        None => {
            let new_conv = conv_svc
                .create(
                    vada_core::db::models::ai_conversation::ConversationInput::default(),
                    Some(&provider_name),
                )
                .await?;
            (new_conv.id, true)
        }
    };

    // 2. 从 DB 加载历史（或用前端 messages）
    let history: Vec<ChatMessage> = if !input.messages.is_empty() {
        input
            .messages
            .iter()
            .filter(|m| m.role != "system")
            .map(|m| ChatMessage {
                role: m.role.clone(),
                content: m.content.clone(),
                tool_calls: m.tool_calls.clone(),
                tool_call_id: m.tool_call_id.clone(),
                name: m.name.clone(),
            })
            .collect()
    } else {
        let history_msgs = conv_svc.load_history_for_chat(&conversation_id).await?;
        history_msgs.into_iter().map(message_to_chat).collect()
    };

    // 3. 拼 system prompt（base + soul + memory + skill）
    let base_system = input.system.clone().unwrap_or_else(|| {
        build_system_prompt_with_date(chrono::Utc::now())
    });

    let soul_ctx = if input.inject_soul {
        let svc = AiSoulService::new(state.data_dir.as_path());
        Some(svc.build_context().await)
    } else {
        None
    };

    let (memory_ctx, injected_ids) = if input.inject_memory {
        let svc = AiMemoryService::new(state.sea.clone());
        let (ctx, ids) = svc.build_context().await;
        (Some(ctx), ids)
    } else {
        (None, Vec::new())
    };

    let (skill_ctx, injected_skill_name) = if let Some(trigger) = &input.skill_trigger {
        let svc = AiSkillService::new(state.data_dir.as_path());
        match svc.find_by_trigger(trigger).await? {
            Some(content) => {
                let name = content.meta.name.clone();
                let body = content.body.clone();
                let ctx = format!(
                    "## 技能「{}」（触发: {}）\n\n{}",
                    name, content.meta.trigger, body
                );
                (Some(ctx), Some(name))
            }
            None => (None, None),
        }
    } else {
        (None, None)
    };

    let mut system = base_system;
    if let Some(s) = soul_ctx {
        if !s.trim().is_empty() {
            system.push_str("\n\n");
            system.push_str(&s);
        }
    }
    if let Some(m) = memory_ctx {
        if !m.trim().is_empty() {
            system.push_str("\n\n");
            system.push_str(&m);
        }
    }
    if let Some(k) = skill_ctx {
        if !k.trim().is_empty() {
            system.push_str("\n\n");
            system.push_str(&k);
        }
    }

    // 4. 拼 messages
    let mut messages: Vec<ChatMessage> = vec![ChatMessage {
        role: "system".to_string(),
        content: system.clone(),
        tool_calls: None,
        tool_call_id: None,
        name: None,
    }];
    messages.extend(history);
    if !input.user_message.is_empty() {
        messages.push(ChatMessage::new("user", input.user_message.clone()));
    }

    // 5. 首次创建时回填 system_snapshot
    if conversation_created {
        let _ = conv_svc.set_system_snapshot(&conversation_id, &system).await;
    }

    Ok(ChatContext {
        messages,
        client,
        conversation_id,
        conversation_created,
        injected_memory_count: injected_ids.len(),
        injected_skill_name,
        injected_memory_ids: injected_ids,
        enable_tools: input.enable_tools,
    })
}

/// 持久化 user + assistant 消息到会话（v2.26.0 / T-3093-5）
///
/// `ai_chat` 和 `ai_chat_stream` 共用。tool_calls 暂不单独持久化（DB schema 已有
/// `tool_calls` 字段但暂未在 chat flow 中回填，留待 T-3093-10 之后迭代）。
///
/// v2.26.5 / T-3098：assistant 消息持久化时把 `output.reasoning` 一并写入，
/// 解决「流式结束 / 刷新页面 / 切换会话后 reasoning 丢失」和「新对话第一轮看不到 reasoning」。
async fn persist_chat_messages(
    state: &AppState,
    conversation_id: &str,
    user_message: &str,
    output: &ToolRunnerOutput,
    skill_trigger: Option<&str>,
) {
    let conv_svc = AiConversationService::new(state.sea.clone());
    if !user_message.is_empty() {
        let _ = conv_svc
            .append_message(
                conversation_id,
                MessageInput {
                    role: "user".to_string(),
                    content: user_message.to_string(),
                    tool_calls: None,
                    tool_call_id: None,
                    skill_trigger: skill_trigger.map(|s| s.to_string()),
                    // v2.26.5 / T-3098：user 消息无 reasoning
                    reasoning: None,
                },
            )
            .await;
    }
    // v2.26.5 / T-3098：assistant 消息持久化 reasoning（None 表示 LLM 未生成或同步版）
    let persisted_reasoning: Option<String> = if output.reasoning.is_empty() {
        None
    } else {
        Some(output.reasoning.clone())
    };
    let _ = conv_svc
        .append_message(
            conversation_id,
            MessageInput {
                role: "assistant".to_string(),
                content: output.reply.clone(),
                tool_calls: None,
                tool_call_id: None,
                skill_trigger: None,
                reasoning: persisted_reasoning,
            },
        )
        .await;
}

// ============================================================================
// 同步版 ai_chat（v2.11.0 T-3005，保留作为向后兼容壳）
// ============================================================================

#[tauri::command]
pub async fn ai_chat(state: State<'_, AppState>, input: ChatInput) -> CmdResult<ChatOutput> {
    let ctx = build_chat_context(&state, &input).await?;

    // 调用 LLM
    let output: ToolRunnerOutput = if ctx.enable_tools {
        let registry = ToolRegistry::default();
        tool_runner::run(
            state.sea.clone(),
            state.data_dir.clone(),
            state.sink.clone(),
            ctx.client.clone(),
            ctx.messages.clone(),
            &registry,
            None,
        )
        .await?
    } else {
        let reply = ctx.client.chat(ctx.messages.clone()).await?;
        // v2.26.5 / T-3098：非工具调用路径无流式 reasoning
        ToolRunnerOutput {
            reply,
            reasoning: String::new(),
            tool_calls: vec![],
            rounds: 1,
            model: ctx.client.provider.model.clone(),
            provider: ctx.client.provider.name.clone(),
        }
    };

    // 持久化
    persist_chat_messages(
        &state,
        &ctx.conversation_id,
        &input.user_message,
        &output,
        input.skill_trigger.as_deref(),
    )
    .await;

    // 记忆 use_count +1
    if !ctx.injected_memory_ids.is_empty() {
        let svc = AiMemoryService::new(state.sea.clone());
        if let Err(e) = svc.bump_used(&ctx.injected_memory_ids).await {
            tracing::warn!("AI 记忆: 累计 use_count 失败: {e}");
        }
    }

    Ok(ChatOutput {
        reply: output.reply,
        model: output.model,
        provider: output.provider,
        tool_calls: output.tool_calls,
        rounds: output.rounds,
        injected_memory_count: ctx.injected_memory_count,
        injected_skill_name: ctx.injected_skill_name,
        conversation_id: Some(ctx.conversation_id),
        conversation_created: ctx.conversation_created,
    })
}

// ============================================================================
// v2.26.0 / T-3093-5：流式 ai_chat_stream
// ============================================================================

/// 流式 AI chat（v2.26.0 / T-3093-5）
///
/// 前端通过 `Channel<AiStreamEvent>` 接收实时事件：
/// 1. `Started{conversationId, model, provider}` — 流式开始
/// 2. `TextDelta / ReasoningDelta / ToolCallDelta` — 实时增量
/// 3. `ToolStarted / ToolFinished` — 工具调用过程
/// 4. `Done{output}` — 正常完成（`CmdResult<ChatOutput>` 的 Ok 值）
/// 5. `Aborted` — 用户中途取消（仍返回 `Ok(ChatOutput)`，reply 是已累积的内容）
/// 6. `Error{message, code}` — 其他错误（返回 `Err`）
///
/// ## 取消
/// - 创建 `CancellationToken` 注册到 `state.active_ai_cancels[conversation_id]`
/// - 用户调 `ai_chat_cancel(conversation_id)` 触发 `token.cancel()`
/// - 流式循环在每轮开始 + 拉流期间检查 `is_cancelled()`，命中后返回 `Err("AI 生成已取消")`
/// - 此时发 `Aborted` 事件（不持久化 assistant 消息，但 user 消息已落库）
///
/// ## 设计取舍
/// - 同步 `ai_chat` 命令**保留原样**（向后兼容；CLI 仍在用）
/// - 前端默认改用 `ai_chat_stream`（见 T-3093-7/8/9）
/// - `Channel<T>` 强类型 + 单订阅者（避免 `app.emit` 多面板重复消费）
#[tauri::command]
pub async fn ai_chat_stream(
    state: State<'_, AppState>,
    input: ChatInput,
    on_event: Channel<AiStreamEvent>,
) -> CmdResult<ChatOutput> {
    let ctx = build_chat_context(&state, &input).await?;

    // 推送 Started 事件
    let _ = on_event.send(AiStreamEvent::Started {
        conversation_id: ctx.conversation_id.clone(),
        model: ctx.client.provider.model.clone(),
        provider: ctx.client.provider.name.clone(),
    });

    // 创建并注册取消令牌
    let cancel_token = CancellationToken::new();
    {
        let mut cancels = state.active_ai_cancels.lock().await;
        // 同一会话同时只允许一个流式：若已有 → 取消旧流式
        if let Some(old) = cancels.insert(ctx.conversation_id.clone(), cancel_token.clone()) {
            old.cancel();
        }
    }

    // 构造 ToolExecutor
    let executor: Arc<dyn ToolExecutor> = if ctx.enable_tools {
        let registry = ToolRegistry::default();
        Arc::new(DefaultToolExecutor::new(
            state.sea.clone(),
            state.data_dir.clone(),
            state.sink.clone(),
            registry,
        ))
    } else {
        // 无工具：构造空 registry 的 executor（实际不会调工具，因 messages 不带 tools）
        let registry = ToolRegistry::with_tools(&[]);
        Arc::new(DefaultToolExecutor::new(
            state.sea.clone(),
            state.data_dir.clone(),
            state.sink.clone(),
            registry,
        ))
    };

    // 把 RunnerEvent 映射为 AiStreamEvent 推给 Channel
    // Channel 不是 Sync，用 Mutex 保护（实际 send 内部是 &self）
    let on_event_clone = on_event.clone();
    let on_event_callback: Box<dyn FnMut(RunnerEvent) + Send> = Box::new(move |evt| {
        if let Some(ai_evt) = map_runner_event(evt) {
            // Channel::send 在 closed 时返回 Err → 静默忽略（前端已断开）
            let _ = on_event_clone.send(ai_evt);
        }
    });

    // 调用流式 runner
    let result = tool_runner::run_stream(
        ctx.client.clone(),
        ctx.messages.clone(),
        executor,
        cancel_token.clone(),
        on_event_callback,
    )
    .await;

    // 清理取消令牌
    {
        let mut cancels = state.active_ai_cancels.lock().await;
        if let Some(stored) = cancels.get(&ctx.conversation_id) {
            if stored.is_cancelled() {
                // 已被取消 → 移除
                cancels.remove(&ctx.conversation_id);
            } else if std::ptr::eq(
                stored as *const _,
                &cancel_token as *const _,
            ) {
                // 同一个 token → 移除
                cancels.remove(&ctx.conversation_id);
            }
            // 已被新 token 替换（同一会话新流式）→ 不动
        }
    }

    // 处理结果
    match result {
        Ok(output) => {
            // 持久化
            persist_chat_messages(
                &state,
                &ctx.conversation_id,
                &input.user_message,
                &output,
                input.skill_trigger.as_deref(),
            )
            .await;

            // 记忆 use_count +1
            if !ctx.injected_memory_ids.is_empty() {
                let svc = AiMemoryService::new(state.sea.clone());
                if let Err(e) = svc.bump_used(&ctx.injected_memory_ids).await {
                    tracing::warn!("AI 记忆: 累计 use_count 失败: {e}");
                }
            }

            // 构造 ChatOutput 并推送 Done
            let chat_output = ChatOutput {
                reply: output.reply.clone(),
                model: output.model.clone(),
                provider: output.provider.clone(),
                tool_calls: output.tool_calls.clone(),
                rounds: output.rounds,
                injected_memory_count: ctx.injected_memory_count,
                injected_skill_name: ctx.injected_skill_name.clone(),
                conversation_id: Some(ctx.conversation_id.clone()),
                conversation_created: ctx.conversation_created,
            };
            let _ = on_event.send(AiStreamEvent::Done {
                output: ChatOutput {
                    reply: output.reply,
                    model: output.model,
                    provider: output.provider,
                    tool_calls: output.tool_calls,
                    rounds: output.rounds,
                    injected_memory_count: ctx.injected_memory_count,
                    injected_skill_name: ctx.injected_skill_name,
                    conversation_id: Some(ctx.conversation_id),
                    conversation_created: ctx.conversation_created,
                },
            });
            Ok(chat_output)
        }
        Err(e) => {
            let msg = e.to_string();
            // 取消 vs 其他错误分流
            if cancel_token.is_cancelled() || msg.contains("取消") {
                let _ = on_event.send(AiStreamEvent::Aborted);
                // user 消息已落库（持久化失败仅 warn），不持久化 assistant
                // 仍然返回 Ok(ChatOutput) 给 IPC 通道（前端用 status 判断 Aborted）
                // 构造部分 ChatOutput（reply 为空，因没收到 Final）
                return Ok(ChatOutput {
                    reply: String::new(),
                    model: ctx.client.provider.model.clone(),
                    provider: ctx.client.provider.name.clone(),
                    tool_calls: vec![],
                    rounds: 0,
                    injected_memory_count: ctx.injected_memory_count,
                    injected_skill_name: ctx.injected_skill_name,
                    conversation_id: Some(ctx.conversation_id),
                    conversation_created: ctx.conversation_created,
                });
            }
            // 真实错误
            let _ = on_event
                .send(AiStreamEvent::Error {
                    message: msg.clone(),
                    code: classify_error(&msg),
                });
            Err(e)
        }
    }
}

/// 错误码分类（v2.26.0 / T-3093-5）
///
/// 把 AppError 字符串映射成前端友好的错误码：
/// - `auth` — 401 / API key 错误
/// - `network` — 网络 / DNS / 连接失败
/// - `timeout` — 超时
/// - `rate_limit` — 429 / 限流
/// - `parse` — SSE 解析失败
/// - `max_rounds` — 5 轮上限
/// - `unknown` — 其他
fn classify_error(msg: &str) -> String {
    let lower = msg.to_lowercase();
    if lower.contains("401") || lower.contains("api key") || lower.contains("unauthorized") {
        return "auth".to_string();
    }
    if lower.contains("429") || lower.contains("rate limit") || lower.contains("too many") {
        return "rate_limit".to_string();
    }
    if lower.contains("timeout") || lower.contains("timed out") {
        return "timeout".to_string();
    }
    if lower.contains("network") || lower.contains("dns") || lower.contains("connection") {
        return "network".to_string();
    }
    if lower.contains("解析") || lower.contains("parse") || lower.contains("json") {
        return "parse".to_string();
    }
    if lower.contains("5 轮") || lower.contains("上限") {
        return "max_rounds".to_string();
    }
    "unknown".to_string()
}

// ============================================================================
// v2.26.0 / T-3093-6：用户中途取消
// ============================================================================

/// 取消指定会话的流式生成（v2.26.0 / T-3093-6）
///
/// - `conversation_id`：要取消的会话 ID（与 `ai_chat_stream` 的 `Started.conversationId` 一致）
/// - 行为：从 `state.active_ai_cancels` 取出 token 并 `cancel()`；流式循环下次检查时退出
/// - 幂等：若会话不在流式状态（已完成 / 未发起），返回 Ok(())
/// - 前端调完无需等待 Aborted 事件（事件会异步到达）
#[tauri::command]
pub async fn ai_chat_cancel(
    state: State<'_, AppState>,
    conversation_id: String,
) -> CmdResult<()> {
    let mut cancels = state.active_ai_cancels.lock().await;
    if let Some(token) = cancels.remove(&conversation_id) {
        token.cancel();
        tracing::info!("ai_chat_cancel: 已触发取消 (conversation_id={})", conversation_id);
    } else {
        tracing::debug!("ai_chat_cancel: 会话不在流式状态 (conversation_id={})", conversation_id);
    }
    Ok(())
}

#[tauri::command]
pub async fn ai_test_connection(state: State<'_, AppState>) -> CmdResult<ChatOutput> {
    let settings = state.settings.get().await?;
    let client = build_from_settings(&settings)?;
    let provider_name = client.provider.name.clone();
    let model = client.provider.model.clone();
    let reply = client.test().await?;
    Ok(ChatOutput {
        reply,
        model,
        provider: provider_name,
        tool_calls: vec![],
        rounds: 1,
        injected_memory_count: 0,
        injected_skill_name: None,
        conversation_id: None,
        conversation_created: false,
    })
}

#[tauri::command]
pub fn ai_placeholders_list() -> CmdResult<Vec<Placeholder>> {
    Ok(vada_core::ai::placeholders::available_placeholders())
}

/// v2.11.0：列出 AI 当前可用的所有工具（用于前端展示 / 调试）
#[tauri::command]
pub fn ai_tools_list() -> CmdResult<Vec<serde_json::Value>> {
    let registry = ToolRegistry::default();
    Ok(registry.all().iter().map(|t| t.to_openai_function()).collect())
}

/// 帮助函数：返回设置错误（避免未使用）
#[allow(dead_code)]
fn _settings_err() -> AppError {
    AppError::Other("设置未初始化".to_string())
}

/// 帮助函数：应用设置
#[allow(dead_code)]
fn _use_settings(_s: Settings) {}

// ============================================================
// 内部辅助
// ============================================================

/// 把 DB Message 转成 OpenAI ChatMessage
fn message_to_chat(m: Message) -> ChatMessage {
    // 解析 tool_calls JSON
    let tool_calls: Option<Vec<OpenAiToolCall>> = m.tool_calls.as_ref().and_then(|v| {
        // 先转 ToolCall（DB DTO）→ 再转 OpenAiToolCall
        let dbo: Vec<ToolCall> = serde_json::from_str(&serde_json::to_string(v).unwrap_or_default())
            .unwrap_or_default();
        Some(
            dbo.into_iter()
                .map(|c| OpenAiToolCall {
                    id: c.id,
                    call_type: c.call_type,
                    function: vada_core::ai::openai_compat::ToolCallFunction {
                        name: c.function.name,
                        arguments: c.function.arguments,
                    },
                })
                .collect(),
        )
    });
    ChatMessage {
        role: m.role,
        content: m.content,
        tool_calls,
        tool_call_id: m.tool_call_id,
        name: None,
    }
}

// ============================================================================
// 单元测试（v2.26.0 / T-3093-5+6）
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use vada_core::ai::tools::{Tool, ToolContext, ToolHandler};
    use vada_core::db::models::settings::AiProvider;
    use async_trait::async_trait;
    use std::sync::Arc as StdArc;
    use wiremock::matchers::{method, path};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    // -------- 工具函数 --------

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

    /// 收集 AiStreamEvent 事件（用 mpsc channel 替代 Tauri Channel 模拟）
    fn collect_events_stream() -> (
        futures::channel::mpsc::UnboundedSender<AiStreamEvent>,
        futures::channel::mpsc::UnboundedReceiver<AiStreamEvent>,
    ) {
        futures::channel::mpsc::unbounded()
    }

    /// mock echo 工具
    #[allow(dead_code)]
    struct EchoTool;
    #[async_trait]
    impl ToolHandler for EchoTool {
        async fn execute(
            &self,
            _ctx: &ToolContext,
            args: serde_json::Value,
        ) -> vada_core::utils::error::CmdResult<serde_json::Value> {
            Ok(args)
        }
    }

    #[allow(dead_code)]
    fn echo_tool() -> Tool {
        Tool {
            name: "echo",
            description: "Echo back the arguments",
            parameters: serde_json::json!({
                "type": "object",
                "properties": {"msg": {"type": "string"}}
            }),
            handler: StdArc::new(EchoTool),
        }
    }

    // -----------------------------------------------------------------
    // 测试 1：map_runner_event 正确映射 5 种 RunnerEvent
    // -----------------------------------------------------------------
    #[test]
    fn map_runner_event_maps_text_delta() {
        let evt = RunnerEvent::TextDelta {
            delta: "hello".to_string(),
        };
        let mapped = map_runner_event(evt).expect("应有映射");
        match mapped {
            AiStreamEvent::TextDelta { delta } => assert_eq!(delta, "hello"),
            _ => panic!("映射错误：{mapped:?}"),
        }
    }

    #[test]
    fn map_runner_event_maps_reasoning_delta() {
        let evt = RunnerEvent::ReasoningDelta {
            delta: "思考中".to_string(),
        };
        let mapped = map_runner_event(evt).expect("应有映射");
        match mapped {
            AiStreamEvent::ReasoningDelta { delta } => assert_eq!(delta, "思考中"),
            _ => panic!(),
        }
    }

    #[test]
    fn map_runner_event_maps_tool_call_delta() {
        let evt = RunnerEvent::ToolCallDelta {
            index: 0,
            id: Some("call_1".to_string()),
            name: Some("echo".to_string()),
            args_delta: Some("{\"a\"".to_string()),
        };
        let mapped = map_runner_event(evt).expect("应有映射");
        match mapped {
            AiStreamEvent::ToolCallDelta {
                index,
                id,
                name,
                arguments_delta,
            } => {
                assert_eq!(index, 0);
                assert_eq!(id.as_deref(), Some("call_1"));
                assert_eq!(name.as_deref(), Some("echo"));
                assert_eq!(arguments_delta.as_deref(), Some("{\"a\""));
            }
            _ => panic!(),
        }
    }

    #[test]
    fn map_runner_event_maps_tool_started() {
        let evt = RunnerEvent::ToolStarted {
            id: "call_1".to_string(),
            name: "echo".to_string(),
            args: serde_json::json!({"a": 1}),
        };
        let mapped = map_runner_event(evt).expect("应有映射");
        match mapped {
            AiStreamEvent::ToolStarted { id, name, args } => {
                assert_eq!(id, "call_1");
                assert_eq!(name, "echo");
                assert_eq!(args, serde_json::json!({"a": 1}));
            }
            _ => panic!(),
        }
    }

    #[test]
    fn map_runner_event_maps_tool_finished() {
        let evt = RunnerEvent::ToolFinished {
            id: "call_1".to_string(),
            name: "echo".to_string(),
            success: true,
            preview: "{\"a\":1}".to_string(),
            error: None,
        };
        let mapped = map_runner_event(evt).expect("应有映射");
        match mapped {
            AiStreamEvent::ToolFinished {
                id,
                name,
                success,
                preview,
                error,
            } => {
                assert_eq!(id, "call_1");
                assert_eq!(name, "echo");
                assert!(success);
                assert_eq!(preview, "{\"a\":1}");
                assert!(error.is_none());
            }
            _ => panic!(),
        }
    }

    #[test]
    fn map_runner_event_skips_final() {
        // Final 事件由 ai_chat_stream 单独发 Done，不在 map_runner_event 透传
        let evt = RunnerEvent::Final {
            reply: "done".to_string(),
            rounds: 1,
        };
        let mapped = map_runner_event(evt);
        assert!(mapped.is_none(), "Final 事件不应被映射");
    }

    // -----------------------------------------------------------------
    // 测试 2：classify_error 正确分类错误
    // -----------------------------------------------------------------
    #[test]
    fn classify_error_auth() {
        assert_eq!(classify_error("AI 接口返回 401：Unauthorized"), "auth");
        assert_eq!(classify_error("invalid api key"), "auth");
    }

    #[test]
    fn classify_error_network() {
        assert_eq!(classify_error("connection refused"), "network");
        assert_eq!(classify_error("dns 解析失败"), "network");
    }

    #[test]
    fn classify_error_rate_limit() {
        assert_eq!(classify_error("HTTP 429: Too Many Requests"), "rate_limit");
        assert_eq!(classify_error("rate limit exceeded"), "rate_limit");
    }

    #[test]
    fn classify_error_parse() {
        assert_eq!(classify_error("AI 响应解析失败: expected `,`"), "parse");
        assert_eq!(classify_error("JSON 格式错误"), "parse");
    }

    #[test]
    fn classify_error_max_rounds() {
        assert_eq!(classify_error("AI 工具调用超过 5 轮上限"), "max_rounds");
    }

    #[test]
    fn classify_error_unknown() {
        assert_eq!(classify_error("some random error"), "unknown");
    }

    // -----------------------------------------------------------------
    // 测试 3：流式事件序列化符合前端契约
    // （验证 camelCase / tag=type / snake_case 变体名）
    // -----------------------------------------------------------------
    #[test]
    fn ai_stream_event_started_serializes_camel_case() {
        let evt = AiStreamEvent::Started {
            conversation_id: "conv-123".to_string(),
            model: "gpt-4o-mini".to_string(),
            provider: "openai".to_string(),
        };
        let json = serde_json::to_string(&evt).expect("序列化成功");
        // 关键字段：type=started, conversationId=conv-123（camelCase）
        assert!(json.contains(r#""type":"started""#), "type tag: {json}");
        assert!(
            json.contains(r#""conversationId":"conv-123""#),
            "conversationId 字段是 camelCase: {json}"
        );
    }

    #[test]
    fn ai_stream_event_text_delta_serializes() {
        let evt = AiStreamEvent::TextDelta {
            delta: "hi".to_string(),
        };
        let json = serde_json::to_string(&evt).unwrap();
        assert!(json.contains(r#""type":"text_delta""#));
        assert!(json.contains(r#""delta":"hi""#));
    }

    #[test]
    fn ai_stream_event_tool_call_delta_args_delta_camel_case() {
        let evt = AiStreamEvent::ToolCallDelta {
            index: 0,
            id: Some("c1".to_string()),
            name: Some("echo".to_string()),
            arguments_delta: Some("{}".to_string()),
        };
        let json = serde_json::to_string(&evt).unwrap();
        // argsDelta 应该是 camelCase
        assert!(
            json.contains(r#""argsDelta":"{}""#),
            "argsDelta 字段是 camelCase: {json}"
        );
    }

    #[test]
    fn ai_stream_event_done_serializes_full_output() {
        let evt = AiStreamEvent::Done {
            output: ChatOutput {
                reply: "hi".to_string(),
                model: "gpt-4o-mini".to_string(),
                provider: "openai".to_string(),
                tool_calls: vec![],
                rounds: 1,
                injected_memory_count: 0,
                injected_skill_name: None,
                conversation_id: Some("conv-1".to_string()),
                conversation_created: false,
            },
        };
        let json = serde_json::to_string(&evt).unwrap();
        assert!(json.contains(r#""type":"done""#));
        assert!(json.contains(r#""reply":"hi""#));
        assert!(json.contains(r#""conversationId":"conv-1""#));
    }

    // -----------------------------------------------------------------
    // 测试 4：流式事件序列（直接驱动 run_stream，验证 map_runner_event 串联）
    // - mock 4 帧纯文本 SSE
    // - 验证序列：4 个 TextDelta + 1 个 Final（被 map_runner_event 过滤为 None）+ 1 个 Done（手动）
    // -----------------------------------------------------------------
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn stream_events_yields_text_deltas_and_final() {
        // 1. 起 wiremock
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

        // 2. 构造 client + mock executor（不依赖 ToolContext）
        let client = StdArc::new(test_client(server.uri()));
        let executor = make_mock_executor(vec![]);

        // 3. 跑 run_stream + 收集所有 AiStreamEvent
        let (tx, mut rx) = collect_events_stream();
        let on_event = Box::new(move |evt: RunnerEvent| {
            if let Some(ai_evt) = map_runner_event(evt) {
                let _ = tx.unbounded_send(ai_evt);
            }
        });
        let cancel = CancellationToken::new();
        let output = tool_runner::run_stream(
            client,
            vec![ChatMessage::new("user", "hi")],
            executor,
            cancel,
            on_event,
        )
        .await
        .expect("run_stream 应成功");

        // 4. 验证 RunnerEvent 序列
        let mut events = Vec::new();
        // v2.26.8：try_next 已废弃，改用 try_recv（futures 0.3.31+ 推荐）
        while let Ok(evt) = rx.try_recv() {
            events.push(evt);
        }

        // TextDelta 4 次
        let text_count = events
            .iter()
            .filter(|e| matches!(e, AiStreamEvent::TextDelta { .. }))
            .count();
        assert_eq!(text_count, 4, "应有 4 个 TextDelta 事件");

        // 第一个 TextDelta 内容
        let first_text = events.iter().find_map(|e| match e {
            AiStreamEvent::TextDelta { delta } => Some(delta.clone()),
            _ => None,
        });
        assert_eq!(first_text.as_deref(), Some("Hello"));

        // 5. 模拟 ai_chat_stream 在 Ok 后发 Done 的逻辑
        let done = AiStreamEvent::Done {
            output: ChatOutput {
                reply: output.reply.clone(),
                model: output.model.clone(),
                provider: output.provider.clone(),
                tool_calls: output.tool_calls.clone(),
                rounds: output.rounds,
                injected_memory_count: 0,
                injected_skill_name: None,
                conversation_id: Some("conv-test".to_string()),
                conversation_created: false,
            },
        };
        let done_json = serde_json::to_string(&done).expect("序列化成功");
        assert!(done_json.contains(r#""type":"done""#));
        assert!(done_json.contains(r#""reply":"Hello, world!""#));
    }

    // -----------------------------------------------------------------
    // 测试 5：取消 → run_stream 返回 Err("AI 生成已取消") → ai_chat_stream 发 Aborted
    // - 简化版：cancel 在 run_stream 启动前已 cancelled（流很快无法 race）
    //   验证：run_stream 在第一轮开始前就检查 cancel → 返回 Err
    // - ai_chat_stream 的 Aborted 分支由 map_runner_event + 流式逻辑保证
    // -----------------------------------------------------------------
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn cancel_triggers_aborted_branch() {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/chat/completions"))
            .respond_with(ResponseTemplate::new(200).set_body_string(sse_response(vec![
                r#"data: {"choices":[{"delta":{"content":"won't be seen"},"finish_reason":"stop"}]}"#,
            ])))
            .expect(0) // 由于取消，run_stream 不应发请求
            .mount(&server)
            .await;

        let client = StdArc::new(test_client(server.uri()));
        let executor = make_mock_executor(vec![]);
        let cancel = CancellationToken::new();
        cancel.cancel(); // 启动前先 cancel

        // 用 mpsc 收集
        let (tx, mut _rx) = collect_events_stream();
        let on_event = Box::new(move |evt: RunnerEvent| {
            if let Some(ai_evt) = map_runner_event(evt) {
                let _ = tx.unbounded_send(ai_evt);
            }
        });

        // run_stream 启动后第一轮立即检查 cancel → 返回 Err
        let result = tool_runner::run_stream(
            client,
            vec![ChatMessage::new("user", "hi")],
            executor,
            cancel,
            on_event,
        )
        .await;

        assert!(result.is_err(), "取消后应返回 Err");
        let err_msg = format!("{}", result.unwrap_err());
        assert!(err_msg.contains("取消"), "错误消息应含「取消」：{err_msg}");

        // 模拟 ai_chat_stream 的 Err 分支：识别为取消 → 发 Aborted
        let aborted = AiStreamEvent::Aborted;
        let aborted_json = serde_json::to_string(&aborted).unwrap();
        assert!(aborted_json.contains(r#""type":"aborted""#));
    }

    /// 构造 mock ToolExecutor（不依赖 ToolContext）
    fn make_mock_executor(tools: Vec<Tool>) -> StdArc<dyn ToolExecutor> {
        struct Mock {
            tools: Vec<Tool>,
        }
        #[async_trait]
        impl ToolExecutor for Mock {
            fn tool_definitions(&self) -> Vec<serde_json::Value> {
                self.tools.iter().map(|t| t.to_openai_function()).collect()
            }
            async fn execute(
                &self,
                tc: &vada_core::ai::openai_compat::ToolCall,
            ) -> ExecutedToolCall {
                ExecutedToolCall {
                    id: tc.id.clone(),
                    name: tc.function.name.clone(),
                    args: tc.function.parse_args().unwrap_or(serde_json::Value::Null),
                    result: String::new(),
                    success: true,
                    error: None,
                }
            }
        }
        StdArc::new(Mock { tools })
    }
}
