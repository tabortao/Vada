//! v2.7.8 / T-1100 重构：快捷录入 AI 解析命令
//!
//! - `ai_extract_task(text)` — 从用户输入文本中提取结构化任务字段
//!   （**标题 + 结构化描述 + 开始时间 + 截止时间**），供 `QuickAddWindow` 提交时调用。
//!
//! 与 `ai_chat` 的区别：`ai_chat` 返回原始 LLM 文本；`ai_extract_task` 强制 JSON 输出
//! 并自带 markdown 围栏容错，适合结构化字段提取场景。
//!
//! v2.33.0（用户反馈"AI 需要智能判断任务所属项目"）：
//! - **恢复 `project_name`**：AI 从注入的【可选项目列表】中匹配项目名称，后端再转为项目 ID
//! - **仍不返回 priority**：优先级由用户手动通过 picker 选择
//!
//! v2.7.3 简化（已部分回退）：
//! - ~~取消 project_name~~ → v2.33.0 恢复
//! - **取消 priority**：AI 不再自动识别优先级（用户手动通过 picker 选择）
//! - **保留 description**：AI 主动结构化补充（参与人 / 时间 / 地点 / 背景）
//! - **保留 title**：动词开头的简短标题
//!
//! v2.7.8 进一步扩展（用户反馈"AI 解析时间逻辑优化"）：
//! - **新增 `started_at`**：从原文识别到的开始时间（"明天下午 3 点" → 当前日期 + 1, 15:00:00）
//! - **保留 `due_date`**：截止时间（AI 识别不到 → null，由调用方补 started_at + 1h）
//! - **时间逻辑**（由调用方执行）：
//!   1. started_at = AI 识别的时间 ?? 创建时间
//!   2. due_date   = AI 识别的截止 ?? started_at + 1h（兜底）
//!
//! 这样设计的好处：
//! 1. AI prompt 更短 → 响应速度更快（v2.7.2 反馈"AI 解析特别慢"）
//! 2. AI 仅做"语言理解"工作（不参与业务决策）→ 准确率更高
//! 3. 项目/优先级是用户的主观选择 → 手动指定更符合用户意图
//!
//! **容错策略**：
//! - LLM 偶尔会包 ` ```json ... ``` ` 围栏 → `strip_markdown_fence` 自动 trim
//! - 字段缺失时给默认值（`description = ""`）
//! - JSON 解析失败时返回 `AppError::Ai` 携带原文，前端可决定是否回退到"原文作为标题"

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::ai::openai_compat::{build_from_settings, ChatMessage};
use crate::ai::prompts::build_task_extract_system_prompt;
use crate::services::project_service::ProjectService;
use crate::utils::error::{AppError, CmdResult};
use crate::AppState;

/// AI 解析结果（v2.7.8 / T-1100 扩展）
///
/// 仅返回「AI 擅长的语言理解」类字段：title + description + started_at + due_date。
/// 项目/标签/优先级由用户手动选择（picker）。
///
/// **v2.7.8 时间规则**（由调用方 `quick_add_ai_process` 落地）：
/// - `started_at`：AI 从原文识别到的时间（"明天下午 3 点" → 当前日期 + 1, 15:00:00）
/// - `due_date`：截止时间。AI 识别不到 → 返回 null（由调用方补 started_at + 1h）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ExtractedTask {
    /// 任务标题（必填，动词开头 ≤ 30 字）
    pub title: String,
    /// 任务描述（v2.7.8：AI 主动结构化补充的内容；后端拼接为「结构化内容 + 原文」）
    #[serde(default)]
    pub description: String,
    /// 开始时间（v2.7.8 新增，ISO-8601 格式 YYYY-MM-DDTHH:mm:ss）
    /// AI 从原文识别到的时间词；无法识别则 null
    #[serde(default)]
    pub started_at: Option<String>,
    /// 截止时间（v2.7.8 保留，ISO-8601 格式 YYYY-MM-DDTHH:mm:ss）
    /// AI 从原文识别到的截止时间；无法识别则 null（由调用方补 started_at + 1h）
    #[serde(default)]
    pub due_date: Option<String>,
    /// v2.33.0：AI 匹配到的项目名称（必须来自【可选项目列表】；无匹配则 null）
    #[serde(default)]
    pub project_name: Option<String>,
}

/// AI 解析入参（v2.7.8：保持与之前兼容，仅含 text）
#[derive(Debug, Deserialize)]
pub struct ExtractInput {
    /// 用户原始输入
    pub text: String,
}

/// 快捷录入 AI 解析命令
///
/// 流程：
/// 1. 读取 settings → 拿到激活的 AI 客户端
/// 2. 拼装 system + user messages（user 第一行带当前时间，便于相对时间换算）
/// 3. 调用 `client.chat(messages)`
/// 4. `strip_markdown_fence` 去除模型可能包上的 ```json ... ``` 围栏
/// 5. `serde_json::from_str` 解析为 `ExtractedTask`
///
/// **失败时**：`AppError::Ai` 携带原始 LLM 输出，前端可降级为"原文作标题"。
#[tauri::command]
pub async fn ai_extract_task(
    state: State<'_, AppState>,
    input: ExtractInput,
) -> CmdResult<ExtractedTask> {
    // 1. 输入空 → 立即报错（不浪费 AI token）
    let text = input.text.trim();
    if text.is_empty() {
        return Err(AppError::Invalid("输入文本不能为空".to_string()));
    }

    // 2. 构造 AI 客户端
    let settings = state.settings.get().await?;
    let client = build_from_settings(&settings)?;

    // 3. 拉取可用项目列表（v2.33.0：让 AI 匹配任务归属项目）
    let projects = ProjectService::new(state.sea.clone())
        .list(false, None)
        .await?;
    let project_names: Vec<String> = projects.into_iter().map(|p| p.name).collect();

    // 4. 拼装 messages（v2.33.0：注入可选项目列表）
    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let user_msg = format!("当前时间：{}\n\n用户输入：\n{}", now, text);
    let messages = vec![
        ChatMessage::new("system", build_task_extract_system_prompt(&project_names)),
        ChatMessage::new("user", user_msg),
    ];

    // 4. 调用 LLM
    let raw = client.chat(messages).await?;

    // 5. 解析 JSON（含 markdown 围栏容错）
    let extracted = parse_extracted_task(&raw)?;
    Ok(extracted)
}

/// 把 LLM 返回的字符串解析为 `ExtractedTask`
pub fn parse_extracted_task(raw: &str) -> CmdResult<ExtractedTask> {
    let cleaned = strip_markdown_fence(raw.trim());
    serde_json::from_str::<ExtractedTask>(&cleaned).map_err(|e| {
        AppError::Ai(format!(
            "AI 返回 JSON 解析失败: {} | 原文: {}",
            e,
            raw.chars().take(500).collect::<String>()
        ))
    })
}

/// 去除 LLM 输出首尾的 markdown 代码块围栏
pub fn strip_markdown_fence(s: &str) -> String {
    let s = s.trim();
    let s = if let Some(rest) = s.strip_prefix("```json") {
        rest.trim_start_matches('\n').trim_start_matches("\r\n")
    } else if let Some(rest) = s.strip_prefix("```") {
        rest.trim_start_matches('\n').trim_start_matches("\r\n")
    } else {
        s
    };
    let s = if let Some(rest) = s.strip_suffix("```") {
        rest.trim_end_matches('\n').trim_end_matches("\r\n")
    } else {
        s
    };
    s.trim().to_string()
}

#[cfg(test)]
mod tests {
    //! v2.7.8 / T-1100 扩展：ai_extract_task 解析逻辑测试
    //!
    //! 覆盖：纯 JSON / markdown 围栏 / 字段缺失默认值 / 错误传播 / v2.7.8 扩展字段

    use super::*;

    #[test]
    fn strip_fence_handles_pure_json() {
        let raw = r#"{"title":"买菜","description":"日用品采购","started_at":null,"due_date":null}"#;
        assert_eq!(strip_markdown_fence(raw), raw);
    }

    #[test]
    fn strip_fence_handles_json_fence() {
        let raw = "```json\n{\"title\":\"买菜\"}\n```";
        let cleaned = strip_markdown_fence(raw);
        assert_eq!(cleaned, "{\"title\":\"买菜\"}");
    }

    #[test]
    fn strip_fence_handles_bare_fence() {
        let raw = "```\n{\"title\":\"买菜\"}\n```";
        let cleaned = strip_markdown_fence(raw);
        assert_eq!(cleaned, "{\"title\":\"买菜\"}");
    }

    #[test]
    fn strip_fence_handles_whitespace() {
        let raw = "  \n```json\n{\"title\":\"x\"}\n```\n  ";
        let cleaned = strip_markdown_fence(raw);
        assert_eq!(cleaned, "{\"title\":\"x\"}");
    }

    #[test]
    fn parse_pure_json_succeeds() {
        // v2.7.8：含 started_at + due_date
        let raw = r#"{"title":"开会","description":"项目复盘会","started_at":"2026-07-18T15:00:00","due_date":"2026-07-18T16:00:00"}"#;
        let parsed = parse_extracted_task(raw).unwrap();
        assert_eq!(parsed.title, "开会");
        assert_eq!(parsed.description, "项目复盘会");
        assert_eq!(parsed.started_at.as_deref(), Some("2026-07-18T15:00:00"));
        assert_eq!(parsed.due_date.as_deref(), Some("2026-07-18T16:00:00"));
    }

    #[test]
    fn parse_with_fence_succeeds() {
        let raw = "```json\n{\"title\":\"买菜\",\"description\":\"日用品采购\",\"started_at\":null,\"due_date\":null}\n```";
        let parsed = parse_extracted_task(raw).unwrap();
        assert_eq!(parsed.title, "买菜");
        assert_eq!(parsed.description, "日用品采购");
        assert_eq!(parsed.started_at, None);
        assert_eq!(parsed.due_date, None);
    }

    #[test]
    fn parse_missing_description_defaults_to_empty() {
        // v2.7.8 兼容旧格式（无 description 字段）
        let raw = r#"{"title":"买菜","started_at":null,"due_date":null}"#;
        let parsed = parse_extracted_task(raw).unwrap();
        assert_eq!(parsed.title, "买菜");
        assert_eq!(parsed.description, "");
        assert_eq!(parsed.started_at, None);
        assert_eq!(parsed.due_date, None);
    }

    #[test]
    fn parse_missing_started_at_defaults_to_none() {
        // v2.7.8 兼容旧格式（无 started_at / due_date 字段）
        let raw = r#"{"title":"买菜","description":"日用品采购"}"#;
        let parsed = parse_extracted_task(raw).unwrap();
        assert_eq!(parsed.started_at, None);
        assert_eq!(parsed.due_date, None);
    }

    #[test]
    fn parse_v273_structured_description() {
        // v2.7.8：description 仍是结构化内容；时间字段独立
        let raw = r#"{"title":"联系张总","description":"参与人：张总\n时间：明天下午 3 点\n背景：合同条款确认","started_at":"2026-07-18T15:00:00","due_date":null}"#;
        let parsed = parse_extracted_task(raw).unwrap();
        assert_eq!(parsed.title, "联系张总");
        assert!(parsed.description.contains("参与人"));
        assert!(parsed.description.contains("时间"));
        assert_eq!(parsed.started_at.as_deref(), Some("2026-07-18T15:00:00"));
        // AI 未识别截止时间 → null（由调用方补 +1h）
        assert_eq!(parsed.due_date, None);
    }

    #[test]
    fn parse_invalid_json_returns_ai_error_with_context() {
        let raw = "not json at all";
        let err = parse_extracted_task(raw).unwrap_err();
        match err {
            AppError::Ai(msg) => {
                assert!(msg.contains("AI 返回 JSON 解析失败"));
                assert!(msg.contains("not json at all"));
            }
            _ => panic!("expected AppError::Ai"),
        }
    }

    #[test]
    fn parse_truncates_long_raw_in_error() {
        let raw = "x".repeat(2000);
        let err = parse_extracted_task(&raw).unwrap_err();
        match err {
            AppError::Ai(msg) => {
                assert!(msg.len() < 2000);
            }
            _ => panic!("expected AppError::Ai"),
        }
    }

    #[test]
    fn extracted_task_serializes_back() {
        let raw = r#"{"title":"x","description":"y","started_at":"2026-07-18T15:00:00","due_date":"2026-07-18T16:00:00","project_name":"P2303上下横朗"}"#;
        let parsed = parse_extracted_task(raw).unwrap();
        let json = serde_json::to_string(&parsed).unwrap();
        assert!(json.contains("\"title\":\"x\""));
        assert!(json.contains("\"description\":\"y\""));
        assert!(json.contains("\"started_at\":\"2026-07-18T15:00:00\""));
        assert!(json.contains("\"due_date\":\"2026-07-18T16:00:00\""));
        assert!(json.contains("\"project_name\":\"P2303上下横朗\""));
        // 优先级仍由用户选择，不应出现 priority 字段
        assert!(!json.contains("priority"));
    }

    #[test]
    fn parse_project_name_optional() {
        // 旧格式无 project_name → None（向后兼容）
        let raw = r#"{"title":"开会","description":"","started_at":null,"due_date":null}"#;
        let parsed = parse_extracted_task(raw).unwrap();
        assert_eq!(parsed.project_name, None);

        // 新格式带 project_name
        let raw = r#"{"title":"开会","project_name":"P2303上下横朗"}"#;
        let parsed = parse_extracted_task(raw).unwrap();
        assert_eq!(parsed.project_name.as_deref(), Some("P2303上下横朗"));
    }
}
