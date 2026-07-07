use serde::Deserialize;
use tauri::State;

use crate::ai::openai_compat::{build_from_settings, ChatMessage};
use crate::ai::placeholders::Placeholder;
use crate::ai::prompts::SYSTEM_PROMPT;
use crate::db::models::settings::Settings;
use crate::utils::error::{AppError, CmdResult};
use crate::AppState;

/// AI 聊天入参
#[derive(Debug, Deserialize)]
pub struct ChatInput {
    pub messages: Vec<ChatMessage>,
    #[serde(default)]
    pub system: Option<String>,
}

#[derive(Debug, serde::Serialize)]
pub struct ChatOutput {
    pub reply: String,
    pub model: String,
    pub provider: String,
}

#[tauri::command]
pub async fn ai_chat(
    state: State<'_, AppState>,
    input: ChatInput,
) -> CmdResult<ChatOutput> {
    let settings = state.settings.get().await?;
    let client = build_from_settings(&settings)?;
    let provider_name = client.provider.name.clone();
    let model = client.provider.model.clone();

    let mut messages = input.messages;
    // 注入系统提示
    let system = input.system.unwrap_or_else(|| SYSTEM_PROMPT.to_string());
    if !messages.iter().any(|m| m.role == "system") {
        messages.insert(
            0,
            ChatMessage {
                role: "system".to_string(),
                content: system,
            },
        );
    }

    let reply = client.chat(messages).await?;
    Ok(ChatOutput {
        reply,
        model,
        provider: provider_name,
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
    })
}

#[tauri::command]
pub fn ai_placeholders_list() -> CmdResult<Vec<Placeholder>> {
    Ok(crate::ai::placeholders::available_placeholders())
}

/// 帮助函数：返回设置错误（避免未使用）
#[allow(dead_code)]
fn _settings_err() -> AppError {
    AppError::Other("设置未初始化".to_string())
}

/// 帮助函数：应用设置
#[allow(dead_code)]
fn _use_settings(_s: Settings) {}
