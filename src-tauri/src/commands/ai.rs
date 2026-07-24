use serde::Deserialize;
use std::sync::Arc;
use tauri::State;

use crate::ai::openai_compat::{build_from_settings, ChatMessage, ToolCall as OpenAiToolCall};
use crate::ai::placeholders::Placeholder;
use crate::ai::prompts::{build_system_prompt_with_date, SYSTEM_PROMPT};
use crate::ai::tool_runner::{self, ToolRunnerOutput};
use crate::ai::tools::ToolRegistry;
use crate::db::models::ai_message::{Message, MessageInput, ToolCall};
use crate::db::models::settings::Settings;
use crate::services::ai_conversation_service::AiConversationService;
use crate::services::ai_memory_service::AiMemoryService;
use crate::services::ai_skill_service::AiSkillService;
use crate::services::ai_soul_service::AiSoulService;
use crate::utils::error::{AppError, CmdResult};
use crate::AppState;

/// AI 聊天入参（v2.11.0 T-3005）
///
/// ## v2.11.0 T-3005 变化
/// - 新增 `conversation_id: Option<String>`：None = 创建新会话；Some = 继续已有会话
/// - 新增 `user_message: String`：本轮 user 输入（持久化用）
/// - `messages` 字段**保留向后兼容**：
///   - 若提供 conversation_id：忽略该字段，从 DB 加载历史
///   - 若 conversation_id = None：仍用前端传入的 messages（v2.10 旧行为）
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

#[derive(Debug, serde::Serialize)]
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

#[tauri::command]
pub async fn ai_chat(
    state: State<'_, AppState>,
    input: ChatInput,
) -> CmdResult<ChatOutput> {
    let settings = state.settings.get().await?;
    let client = Arc::new(build_from_settings(&settings)?);
    let provider_name = client.provider.name.clone();
    let model = client.provider.model.clone();

    // ============================================================
    // T-3005：会话管理
    // ============================================================
    let conv_svc = AiConversationService::new(state.sea.clone());
    let (conversation_id, conversation_created) = match &input.conversation_id {
        Some(id) => {
            // 验证会话存在（无效 ID → 创建新会话）
            match conv_svc.get(id).await {
                Ok(_) => (id.clone(), false),
                Err(_) => {
                    let new_conv = conv_svc
                        .create(
                            crate::db::models::ai_conversation::ConversationInput::default(),
                            Some(&provider_name),
                        )
                        .await?;
                    (new_conv.id, true)
                }
            }
        }
        None => {
            let new_conv = conv_svc
                .create(
                    crate::db::models::ai_conversation::ConversationInput::default(),
                    Some(&provider_name),
                )
                .await?;
            (new_conv.id, true)
        }
    };

    // ============================================================
    // T-3005：从 DB 加载历史（或用前端 messages）
    // ============================================================
    let history: Vec<ChatMessage> = if !input.messages.is_empty() {
        // 旧行为：前端传 messages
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
        // T-3005 新行为：从 DB 加载历史（自动压缩）
        let history_msgs = conv_svc.load_history_for_chat(&conversation_id).await?;
        history_msgs.into_iter().map(message_to_chat).collect()
    };

    // ============================================================
    // T-3003 / T-3004 / 灵魂注入
    // ============================================================
    // 1. 拼装 base system prompt
    //    v2.13.3 / T-3033-fix3：默认情况下注入当前日期上下文（业界主流反幻觉方案）
    //    如调用方传了自定义 system（input.system），尊重调用方选择不做注入
    let base_system = input.system.unwrap_or_else(|| {
        build_system_prompt_with_date(chrono::Utc::now())
    });

    // 2. 注入灵魂三件套
    let soul_ctx = if input.inject_soul {
        let svc = AiSoulService::new(state.data_dir.as_path());
        Some(svc.build_context().await)
    } else {
        None
    };

    // 3. 注入长期记忆
    let (memory_ctx, injected_ids) = if input.inject_memory {
        let svc = AiMemoryService::new(state.sea.clone());
        let (ctx, ids) = svc.build_context().await;
        (Some(ctx), ids)
    } else {
        (None, Vec::new())
    };

    // 4. 注入技能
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
    // 5. 拼装最终 system prompt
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
    let injected_count = injected_ids.len();

    // ============================================================
    // 拼装 messages
    // ============================================================
    let mut messages: Vec<ChatMessage> = vec![ChatMessage {
        role: "system".to_string(),
        content: system.clone(),
        tool_calls: None,
        tool_call_id: None,
        name: None,
    }];
    messages.extend(history);
    // 追加本轮 user 消息
    if !input.user_message.is_empty() {
        messages.push(ChatMessage::new("user", input.user_message.clone()));
    }

    // 记录 system_snapshot（首次创建时回填）
    if conversation_created {
        let _ = conv_svc.set_system_snapshot(&conversation_id, &system).await;
    }

    // ============================================================
    // 调用 LLM（工具调用分支 / 纯对话分支）
    // ============================================================
    let output: ToolRunnerOutput = if input.enable_tools {
        let registry = ToolRegistry::default();
        tool_runner::run(
            state.sea.clone(),
            state.data_dir.clone(),
            state.app.clone(),
            client,
            messages.clone(),
            &registry,
            None,
        )
        .await?
    } else {
        // 纯对话
        let reply = client.chat(messages.clone()).await?;
        ToolRunnerOutput {
            reply,
            tool_calls: vec![],
            rounds: 1,
            model: model.clone(),
            provider: provider_name.clone(),
        }
    };

    // ============================================================
    // T-3005：持久化 user + assistant + tool 消息到 DB
    // ============================================================
    if !input.user_message.is_empty() {
        let _ = conv_svc
            .append_message(
                &conversation_id,
                MessageInput {
                    role: "user".to_string(),
                    content: input.user_message.clone(),
                    tool_calls: None,
                    tool_call_id: None,
                    skill_trigger: input.skill_trigger.clone(),
                },
            )
            .await;
    }
    // assistant 消息
    let _ = conv_svc
        .append_message(
            &conversation_id,
            MessageInput {
                role: "assistant".to_string(),
                content: output.reply.clone(),
                tool_calls: None,
                tool_call_id: None,
                skill_trigger: None,
            },
        )
        .await;

    // ============================================================
    // 记忆使用统计（注入成功后 +1）
    // ============================================================
    if injected_count > 0 {
        let svc = AiMemoryService::new(state.sea.clone());
        if let Err(e) = svc.bump_used(&injected_ids).await {
            tracing::warn!("AI 记忆: 累计 use_count 失败: {e}");
        }
    }

    Ok(ChatOutput {
        reply: output.reply,
        model: output.model,
        provider: output.provider,
        tool_calls: output.tool_calls,
        rounds: output.rounds,
        injected_memory_count: injected_count,
        injected_skill_name,
        conversation_id: Some(conversation_id),
        conversation_created,
    })
}

#[tauri::command]
pub async fn ai_test_connection(
    state: State<'_, AppState>,
) -> CmdResult<ChatOutput> {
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
    Ok(crate::ai::placeholders::available_placeholders())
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
                    function: crate::ai::openai_compat::ToolCallFunction {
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
