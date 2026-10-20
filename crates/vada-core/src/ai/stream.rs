//! AI 流式输出 — SSE 解析层（v2.26.0 / T-3093-2）
//!
//! ## 设计目标
//! 把 LLM 厂商（OpenAI / DeepSeek / 通义千问等）返回的 `text/event-stream`
//! 字节流解析为结构化 `StreamDelta`，并提供 `StreamAccumulator` 跨 chunk
//! 累积工具调用参数。
//!
//! ## SSE 协议要点
//! - 每个事件以空行（`\n\n` 或 `\r\n\r\n`）分隔
//! - 事件内每行形如 `field: value`；`data:` 是核心字段
//! - 多行 `data:` 会被拼接（中间无空行）→ `data: foo\ndata: bar` = `"foobar"`
//! - 注释行以 `:` 开头（不是 `data:`）
//! - 终止信号 `data: [DONE]`
//! - 字节可能切在 JSON 中间（HTTP chunk 边界 ≠ SSE 事件边界）
//!   → 解析器必须维护 buffer，跨调用累积
//!
//! ## 调用方
//! - [`crate::ai::openai_compat::OpenAiCompat::chat_stream`] — 喂 bytes
//! - [`crate::ai::tool_runner::run_stream`] — 用 `StreamAccumulator` 跨 delta
//!   累积工具调用参数
//!
//! ## 测试
//! 见文件末尾 `#[cfg(test)] mod tests`（8 用例）

use std::collections::HashMap;

use serde::Deserialize;

use crate::ai::openai_compat::ToolCall;

// ============================================================================
// 数据结构
// ============================================================================

/// 单次 SSE 帧解析后的增量（v2.26.0 / T-3093-2）
///
/// 每次 `parse_sse_chunk` 调用可能返回 0..N 个 delta（一个 HTTP chunk 可能
/// 包含多个完整 SSE 事件，也可能一个都没攒完）。
#[derive(Debug, Clone, Default)]
pub struct StreamDelta {
    /// 文本增量（OpenAI: `choices[0].delta.content`）
    pub content_delta: Option<String>,
    /// 推理增量（DeepSeek R1 / o1 类: `choices[0].delta.reasoning_content`）
    pub reasoning_delta: Option<String>,
    /// 工具调用增量（按 index 区分；可能跨多个 delta 累积）
    pub tool_calls: Vec<ToolCallDelta>,
    /// 流结束原因（`"stop"` / `"tool_calls"` / `"length"` / `"content_filter"`）
    pub finish_reason: Option<String>,
    /// Token 用量统计（仅最后一帧可能带，OpenAI 默认 streaming 不返回）
    pub usage: Option<Usage>,
}

/// 工具调用的单次增量（v2.26.0 / T-3093-2）
#[derive(Debug, Clone, Default)]
pub struct ToolCallDelta {
    /// 工具调用在 `choices[0].delta.tool_calls` 数组中的下标
    pub index: usize,
    /// 工具调用 ID（首次出现时携带）
    pub id: Option<String>,
    /// 工具名（首次出现时携带）
    pub name: Option<String>,
    /// 参数 JSON 片段（跨多次 delta 累积）
    pub arguments_delta: Option<String>,
}

/// Token 用量（v2.26.0 / T-3093-2；OpenAI 协议 `usage` 字段）
///
/// 当前仅用作 `SseFrame.usage` 反序列化载体，具体 token 字段在流式阶段未做统计。
/// 保留 `Default` 以便 SSE 解析时即使没 usage 帧也不报错。
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Usage {
    #[serde(default)]
    #[allow(dead_code)]
    pub prompt_tokens: u32,
    #[serde(default)]
    #[allow(dead_code)]
    pub completion_tokens: u32,
    #[serde(default)]
    #[allow(dead_code)]
    pub total_tokens: u32,
}

/// 跨 chunk 累积器（v2.26.0 / T-3093-2）
///
/// LLM 流式响应中，工具调用的 `id` / `name` 仅在第一个 delta 出现，
/// `arguments` 跨多个 delta 累积。`StreamAccumulator` 按 index 合并。
pub struct StreamAccumulator {
    /// `index → 累积中的 ToolCall`
    pub calls: HashMap<usize, ToolCall>,
    /// 累积的文本内容
    pub content: String,
    /// 累积的推理内容
    pub reasoning: String,
    /// 流是否结束（由 `finish_reason` 设置）
    pub finished: bool,
    /// v2.26.0 / T-3093-4：流结束原因（`"stop"` / `"tool_calls"` / `"length"` / `"content_filter"`）
    ///
    /// 之前版本只存 `finished: bool`，丢了具体值；run_stream 需要据此判断
    /// 「最终回复」还是「工具调用」分支。
    pub finish_reason: Option<String>,
}

impl Default for StreamAccumulator {
    fn default() -> Self {
        Self::new()
    }
}

impl StreamAccumulator {
    /// 新建空累积器
    pub fn new() -> Self {
        Self {
            calls: HashMap::new(),
            content: String::new(),
            reasoning: String::new(),
            finished: false,
            finish_reason: None,
        }
    }

    /// 应用一个 delta 到累积器
    ///
    /// - 文本 / 推理直接拼接
    /// - 工具调用按 `index` 合并：首次见 `id` / `name` 写入，后续 `arguments_delta` 追加
    pub fn apply(&mut self, d: StreamDelta) {
        if let Some(c) = d.content_delta {
            self.content.push_str(&c);
        }
        if let Some(r) = d.reasoning_delta {
            self.reasoning.push_str(&r);
        }
        for tc_delta in d.tool_calls {
            let entry = self.calls.entry(tc_delta.index).or_insert_with(|| ToolCall {
                id: String::new(),
                call_type: "function".to_string(),
                function: crate::ai::openai_compat::ToolCallFunction {
                    name: String::new(),
                    arguments: String::new(),
                },
            });
            if let Some(id) = tc_delta.id {
                if !id.is_empty() {
                    entry.id = id;
                }
            }
            if let Some(name) = tc_delta.name {
                if !name.is_empty() {
                    entry.function.name = name;
                }
            }
            if let Some(args) = tc_delta.arguments_delta {
                entry.function.arguments.push_str(&args);
            }
        }
        if let Some(fr) = d.finish_reason {
            self.finished = true;
            // 取首次出现的 finish_reason（OpenAI 协议通常单帧携带）
            if self.finish_reason.is_none() {
                self.finish_reason = Some(fr);
            }
        }
    }

    /// v2.26.0 / T-3093-4：取出按 index 排序的完整工具调用列表（不消费 self）
    ///
    /// 与旧 `into_tool_calls(self)` 区别：保留 `content` / `reasoning` / `finished`
    /// 字段，便于调用方在「先消费 tool_calls，再读 content」场景下使用。
    /// 旧方法仍保留以保持向后兼容。
    pub fn take_tool_calls(&mut self) -> Vec<ToolCall> {
        let mut keys: Vec<usize> = self.calls.keys().copied().collect();
        keys.sort_unstable();
        keys.into_iter()
            .filter_map(|k| self.calls.remove(&k))
            .collect()
    }

    /// 取出按 index 排序的完整工具调用列表（消费 self；旧 API）
    ///
    /// v2.26.0 起被 `take_tool_calls` 替代，仅保留供向后兼容；测试代码仍在使用。
    #[allow(dead_code)]
    pub fn into_tool_calls(mut self) -> Vec<ToolCall> {
        self.take_tool_calls()
    }

    /// 当前内容（仅 content，不含 reasoning / 工具）
    ///
    /// v2.26.0 起被直接访问 `acc.content` 替代，仅保留供向后兼容；测试代码仍在使用。
    #[allow(dead_code)]
    pub fn current_content(&self) -> &str {
        &self.content
    }
}

// ============================================================================
// SSE 解析（核心）
// ============================================================================

/// SSE 数据帧（中间结构）
#[derive(Debug, Default, Deserialize)]
struct SseFrame {
    #[serde(default)]
    choices: Vec<SseChoice>,
    /// 可选 usage（仅 OpenAI `stream_options.include_usage=true` 时出现）
    #[serde(default)]
    usage: Option<Usage>,
}

#[derive(Debug, Default, Deserialize)]
struct SseChoice {
    #[serde(default)]
    delta: SseDelta,
    /// 可能没有这个字段（如 `[DONE]` 或 usage 帧）
    #[serde(default)]
    finish_reason: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
struct SseDelta {
    #[serde(default)]
    content: Option<String>,
    /// DeepSeek R1 / o1 系列专属
    #[serde(default)]
    reasoning_content: Option<String>,
    #[serde(default)]
    tool_calls: Vec<SseToolCallDelta>,
}

#[derive(Debug, Default, Deserialize)]
struct SseToolCallDelta {
    #[serde(default)]
    index: usize,
    #[serde(default)]
    id: Option<String>,
    /// 工具名在 `function.name` 内
    #[serde(default)]
    function: Option<SseFunctionDelta>,
}

#[derive(Debug, Default, Deserialize)]
struct SseFunctionDelta {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    arguments: Option<String>,
}

/// 解析一段字节流，产出 (本帧解析出的 deltas, 尚未消费的剩余字节)
///
/// ## 返回值
/// - `deltas`: 0..N 个 `StreamDelta`（可能为空——chunk 切在事件中间）
/// - `remaining`: 留到下次调用时拼接的字节（不完整的 SSE 事件末尾）
///
/// ## 容错策略
/// - UTF-8 解码失败 → 把有效部分解出来，损坏字节放入 remaining
/// - 非法 JSON → 跳过该帧，记录 `tracing::warn`
/// - 未知字段 → 忽略（serde 默认）
/// - `data: [DONE]` → 视为流结束，remaining = 空，deltas = 空
///
/// ## 单测
/// 见 `#[cfg(test)] mod tests`（8 用例覆盖标准 / 多行 / 跨 chunk / 注释 / DONE / 错误等）
pub fn parse_sse_chunk(bytes: &[u8]) -> (Vec<StreamDelta>, Vec<u8>) {
    // 1. utf-8 解码（容错：取最长有效前缀）
    let (text, rest) = match std::str::from_utf8(bytes) {
        Ok(s) => (s.to_string(), Vec::new()),
        Err(e) => {
            // 取有效前缀 + 剩余字节留到下次
            let valid_up_to = e.valid_up_to();
            let valid = std::str::from_utf8(&bytes[..valid_up_to])
                .unwrap_or("")
                .to_string();
            (valid, bytes[valid_up_to..].to_vec())
        }
    };

    // 2. 按双换行分隔事件（支持 \n\n 和 \r\n\r\n）
    //    策略：扫描 text，把完整事件送解析，剩余部分（含半截事件）留到下次
    let mut deltas = Vec::new();
    let mut consumed = 0usize;

    // 找下一个事件边界
    while let Some(rel_end) = find_event_end(&text[consumed..]) {
        let event_text = &text[consumed..consumed + rel_end];
        consumed += rel_end;

        // 提取 data: 行（可能多行）
        let data_lines: Vec<&str> = event_text
            .lines()
            .filter_map(|line| {
                let line = line.trim_end_matches('\r');
                if line.is_empty() {
                    return None;
                }
                // 注释行（`:` 开头）跳过
                if line.starts_with(':') {
                    return None;
                }
                // 必须是 data: 字段
                if let Some(rest) = line.strip_prefix("data:") {
                    // 去掉前导空格（按 SSE 规范：data: 后一个空格会被吃掉）
                    Some(rest.strip_prefix(' ').unwrap_or(rest))
                } else {
                    None
                }
            })
            .collect();

        if data_lines.is_empty() {
            continue;
        }

        let joined = data_lines.join("\n");
        let trimmed = joined.trim();

        // 终止信号
        if trimmed == "[DONE]" {
            // [DONE] 不产生 delta，但 remaining 视为结束（consumed 已到 event 末尾）
            // 外层 caller 会看到没有新事件即结束
            continue;
        }

        // 解析 JSON
        match serde_json::from_str::<SseFrame>(trimmed) {
            Ok(frame) => {
                // 合并所有 choice 的 delta（OpenAI 协议通常只有 1 个 choice）
                let mut merged = StreamDelta::default();
                for choice in frame.choices {
                    if let Some(c) = choice.delta.content {
                        merged.content_delta.get_or_insert_with(String::new).push_str(&c);
                    }
                    if let Some(r) = choice.delta.reasoning_content {
                        merged.reasoning_delta.get_or_insert_with(String::new).push_str(&r);
                    }
                    for tc in choice.delta.tool_calls {
                        merged.tool_calls.push(ToolCallDelta {
                            index: tc.index,
                            id: tc.id,
                            name: tc.function.as_ref().and_then(|f| f.name.clone()),
                            arguments_delta: tc.function.and_then(|f| f.arguments),
                        });
                    }
                    if let Some(fr) = choice.finish_reason {
                        merged.finish_reason.get_or_insert(fr);
                    }
                }
                merged.usage = frame.usage;
                deltas.push(merged);
            }
            Err(e) => {
                tracing::warn!("SSE 帧 JSON 解析失败: {e}; payload={trimmed}");
                // 容错：跳过该帧，不 panic
            }
        }
    }

    // 3. 未消费部分（半截事件）留到下次
    let remaining = if consumed < text.len() {
        let mut r = rest;
        r.extend_from_slice(text[consumed..].as_bytes());
        r
    } else {
        rest
    };

    (deltas, remaining)
}

/// 在 text 中查找下一个 SSE 事件结束位置（双换行）
///
/// 返回 **结束位置**（即双换行之后的位置），不是事件文本末尾。
/// 如果没找到完整事件边界，返回 None。
fn find_event_end(text: &str) -> Option<usize> {
    // 同时支持 \n\n 和 \r\n\r\n
    // 用 bytes 级别扫描更稳
    let bytes = text.as_bytes();
    let mut i = 0;
    while i + 1 < bytes.len() {
        if bytes[i] == b'\n' && bytes[i + 1] == b'\n' {
            return Some(i + 2);
        }
        if i + 3 < bytes.len()
            && bytes[i] == b'\r'
            && bytes[i + 1] == b'\n'
            && bytes[i + 2] == b'\r'
            && bytes[i + 3] == b'\n'
        {
            return Some(i + 4);
        }
        i += 1;
    }
    None
}

// ============================================================================
// 单元测试（8 用例，T-3093-2）
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    /// 辅助：把字符串字面量转 `&'static [u8]`（避免每个测试都写 as_bytes）
    fn b(s: &str) -> &[u8] {
        s.as_bytes()
    }

    /// 1. 标准 SSE 帧解析
    #[test]
    fn parse_standard_sse_frame() {
        let payload = b(
            "data: {\"choices\":[{\"delta\":{\"content\":\"Hello\"},\"finish_reason\":null}]}\n\n",
        );
        let (deltas, rem) = parse_sse_chunk(&payload);
        assert!(rem.is_empty(), "无剩余字节");
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0].content_delta.as_deref(), Some("Hello"));
        assert_eq!(deltas[0].finish_reason, None);
    }

    /// 2. 多行 `data:` 行合并（SSE 协议允许）
    #[test]
    fn parse_multiline_data_lines_merged() {
        let payload = b(
            "data: {\"choices\":[{\"delta\":{\ndata: \"content\":\"Hi\"\ndata: },\"finish_reason\":null}]}\n\n",
        );
        let (deltas, rem) = parse_sse_chunk(&payload);
        assert!(rem.is_empty());
        assert_eq!(deltas.len(), 1);
        // 多行拼接 → JSON 解析成功
        assert_eq!(deltas[0].content_delta.as_deref(), Some("Hi"));
    }

    /// 3. `[DONE]` 标记处理
    #[test]
    fn parse_done_marker() {
        let payload = b("data: [DONE]\n\n");
        let (deltas, rem) = parse_sse_chunk(&payload);
        assert!(rem.is_empty());
        assert!(deltas.is_empty(), "[DONE] 不产生 delta");
    }

    /// 4. 跨 chunk 边界（半截 JSON 留到下次）
    #[test]
    fn parse_chunk_boundary_splits_json() {
        // 第一帧只到 data: { 前缀
        let part1 = b("data: {\"choices\":[{\"delta\":{\"con");
        let (deltas, rem) = parse_sse_chunk(&part1);
        assert!(deltas.is_empty(), "无完整事件，0 deltas");
        assert!(!rem.is_empty(), "未消费字节留到下次");

        // 第二帧补全
        let mut part2 = rem.clone();
        part2.extend_from_slice(
            b("tent\":\"World\"},\"finish_reason\":\"stop\"}]}\n\n"),
        );
        let (deltas, rem) = parse_sse_chunk(&part2);
        assert!(rem.is_empty());
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0].content_delta.as_deref(), Some("World"));
        assert_eq!(deltas[0].finish_reason.as_deref(), Some("stop"));
    }

    /// 5. 注释行（`:` 开头）跳过
    #[test]
    fn parse_skips_comment_lines() {
        let payload = b(
            ": this is a comment\nevent: message\ndata: {\"choices\":[{\"delta\":{\"content\":\"OK\"}}]}\n\n",
        );
        let (deltas, rem) = parse_sse_chunk(&payload);
        assert!(rem.is_empty());
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0].content_delta.as_deref(), Some("OK"));
    }

    /// 6. 非法 JSON 容错（warn + 跳过，不 panic）
    #[test]
    fn parse_invalid_json_skipped() {
        let payload = b("data: {not valid json\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"OK\"}}]}\n\n");
        let (deltas, rem) = parse_sse_chunk(&payload);
        assert!(rem.is_empty());
        // 第一帧被跳过，只剩第二帧
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0].content_delta.as_deref(), Some("OK"));
    }

    /// 7. `finish_reason` 提取
    #[test]
    fn parse_finish_reason_extraction() {
        let payload = b(
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"length\"}]}\n\n",
        );
        let (deltas, rem) = parse_sse_chunk(&payload);
        assert!(rem.is_empty());
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0].finish_reason.as_deref(), Some("length"));
    }

    /// 8. StreamAccumulator 多 `tool_calls` index 并行累积
    #[test]
    fn stream_accumulator_tool_calls_parallel() {
        let mut acc = StreamAccumulator::new();

        // 第 1 轮：2 个 tool_call 各带 id + name
        acc.apply(StreamDelta {
            tool_calls: vec![
                ToolCallDelta {
                    index: 0,
                    id: Some("call_1".to_string()),
                    name: Some("create_task".to_string()),
                    arguments_delta: Some(r#"{"title":"#.to_string()),
                },
                ToolCallDelta {
                    index: 1,
                    id: Some("call_2".to_string()),
                    name: Some("list_tasks".to_string()),
                    arguments_delta: Some(r##"{"filter":"##.to_string()),
                },
            ],
            ..Default::default()
        });

        // 第 2 轮：两个工具继续追加 arguments
        acc.apply(StreamDelta {
            tool_calls: vec![
                ToolCallDelta {
                    index: 0,
                    id: None,
                    name: None,
                    arguments_delta: Some(r#""A"}"#.to_string()),
                },
                ToolCallDelta {
                    index: 1,
                    id: None,
                    name: None,
                    arguments_delta: Some(r##""today"}"##.to_string()),
                },
            ],
            ..Default::default()
        });

        let calls = acc.into_tool_calls();
        assert_eq!(calls.len(), 2);
        assert_eq!(calls[0].id, "call_1");
        assert_eq!(calls[0].function.name, "create_task");
        assert_eq!(calls[0].function.arguments, r##"{"title":"A"}"##);
        assert_eq!(calls[1].id, "call_2");
        assert_eq!(calls[1].function.name, "list_tasks");
        assert_eq!(calls[1].function.arguments, r#"{"filter":"today"}"#);
    }

    // ========================================================================
    // 额外健壮性测试（保险，不计入 8 个主用例）
    // ========================================================================

    #[test]
    fn parse_empty_chunk_returns_empty() {
        let (deltas, rem) = parse_sse_chunk(b(""));
        assert!(deltas.is_empty());
        assert!(rem.is_empty());
    }

    #[test]
    fn parse_reasoning_content_delta() {
        let payload = b(
            "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"thinking...\"}}]}\n\n",
        );
        let (deltas, rem) = parse_sse_chunk(&payload);
        assert!(rem.is_empty());
        assert_eq!(deltas[0].reasoning_delta.as_deref(), Some("thinking..."));
    }

    #[test]
    fn parse_usage_field() {
        let payload = b(
            "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":20,\"total_tokens\":30}}\n\n",
        );
        let (deltas, rem) = parse_sse_chunk(&payload);
        assert!(rem.is_empty());
        let usage = deltas[0].usage.as_ref().expect("usage 应存在");
        assert_eq!(usage.prompt_tokens, 10);
        assert_eq!(usage.completion_tokens, 20);
        assert_eq!(usage.total_tokens, 30);
    }

    #[test]
    fn accumulator_text_concatenation() {
        let mut acc = StreamAccumulator::new();
        for c in ["你", "好", "，", "世", "界"] {
            acc.apply(StreamDelta {
                content_delta: Some(c.to_string()),
                ..Default::default()
            });
        }
        assert_eq!(acc.current_content(), "你好，世界");
        assert!(!acc.finished);
    }

    #[test]
    fn accumulator_finish_marks_finished() {
        let mut acc = StreamAccumulator::new();
        acc.apply(StreamDelta {
            content_delta: Some("x".to_string()),
            finish_reason: Some("stop".to_string()),
            ..Default::default()
        });
        assert!(acc.finished);
    }
}
