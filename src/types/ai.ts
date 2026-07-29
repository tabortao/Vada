/**
 * AI 助理类型定义（v2.11.0 T-3001~T-3005）
 *
 * 与后端 `src-tauri/src/db/models/ai_*.rs` 严格对齐
 */

// ============================================================
// 灵魂三件套（T-3002）
// ============================================================

export type SoulKind = "soul" | "agents" | "user";

export interface AiSoulMetaInfo {
  soulDir: string;
  soulPath: string;
  agentsPath: string;
  userPath: string;
  totalSize: number;
}

// ============================================================
// 记忆系统（T-3003）
// ============================================================

export type MemoryKind = "preference" | "habit" | "project" | "user_info" | "custom";
export type MemorySource = "user" | "ai" | "system";

export interface AiMemory {
  id: string;
  kind: MemoryKind;
  key: string;
  content: string;
  source: MemorySource;
  importance: number;
  enabled: number;
  tags: string[] | null;
  use_count: number;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiMemoryInput {
  kind: MemoryKind;
  key: string;
  content: string;
  source?: MemorySource;
  importance?: number;
  enabled?: number;
  tags?: string[] | null;
}

export interface AiMemoryUpdate {
  content?: string;
  source?: MemorySource;
  importance?: number;
  enabled?: number;
  tags?: string[] | null;
}

export interface AiMemoryFilter {
  kind?: MemoryKind;
  enabled?: number;
  keyword?: string;
  conversation_id?: string;
}

export interface AiMemoryKindStats {
  kind: MemoryKind;
  count: number;
  enabled_count: number;
}

export interface AiMemoryPromptItem {
  id: string;
  kind: MemoryKind;
  key: string;
  content: string;
  importance: number;
  tags: string[] | null;
}

export interface AiMemoryMeta {
  kinds: string[];
  sources: string[];
  max_inject_count: number;
  max_inject_chars: number;
}

// ============================================================
// 技能系统（T-3004）
// ============================================================

export interface SkillMeta {
  id: string;
  file_name: string;
  name: string;
  description: string;
  trigger: string;
  enabled: boolean;
  path: string;
  size: number;
  is_system: boolean;
  modified_at: string | null;
}

export interface SkillContent {
  meta: SkillMeta;
  body: string;
}

export interface SkillTrigger {
  id: string;
  name: string;
  trigger: string;
  description: string;
}

export interface AiSkillMeta {
  skills_dir: string;
  total_count: number;
  enabled_count: number;
}

// ============================================================
// 多对话历史（T-3005）
// ============================================================

export type MessageRole = "user" | "assistant" | "system" | "tool";

export interface ToolCallFunction {
  name: string;
  arguments: string;
}

export interface ToolCall {
  id: string;
  type: string;
  function: ToolCallFunction;
}

export interface AiMessage {
  id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  tool_calls: ToolCall[] | null;
  tool_call_id: string | null;
  /**
   * v2.26.5 / T-3098：推理内容（DeepSeek R1 / o1 等模型）
   * - 仅 assistant 消息有值
   * - `null` = LLM 未生成 reasoning 或同步版（非流式）调用
   * - 前端从 DB 加载消息时拿到此字段，渲染「思考过程」折叠面板
   * - 流式期间由 `ChatStreamSession.reasoning` 实时累积（内存），流式结束后
   *   通过 `append_message` 持久化到 DB
   */
  reasoning: string | null;
  skill_trigger: string | null;
  created_at: string;
}

export interface AiMessageInput {
  role: MessageRole;
  content: string;
  tool_calls?: ToolCall[] | null;
  tool_call_id?: string | null;
  /** v2.26.5 / T-3098：推理内容（仅 assistant 消息使用） */
  reasoning?: string | null;
  skill_trigger?: string | null;
}

export interface AiConversation {
  id: string;
  title: string;
  system_snapshot: string | null;
  provider: string;
  archived: number;
  created_at: string;
  updated_at: string;
}

export interface AiConversationInput {
  title: string;
}

export interface AiConversationUpdate {
  title?: string;
  archived?: number;
}

export interface AiConversationWithMeta {
  id: string;
  title: string;
  system_snapshot: string | null;
  provider: string;
  archived: number;
  created_at: string;
  updated_at: string;
  message_count: number;
  last_user_preview: string | null;
}

export interface AiConversationFilter {
  include_archived?: boolean;
  provider?: string | null;
}

export interface AiConversationMeta {
  compress_threshold: number;
  compress_batch: number;
  max_history_messages: number;
  preview_chars: number;
}

// ============================================================
// AI 聊天（T-3001~T-3005 汇总）
// ============================================================

export interface ChatInput {
  messages?: Array<{ role: MessageRole; content: string }>;
  system?: string;
  enable_tools?: boolean;
  inject_memory?: boolean;
  inject_soul?: boolean;
  skill_trigger?: string | null;
  conversation_id?: string | null;
  user_message?: string;
}

export interface ExecutedToolCall {
  id: string;
  name: string;
  args: unknown;
  result: string;
  success: boolean;
  error?: string | null;
}

export interface ChatOutput {
  reply: string;
  model: string;
  provider: string;
  tool_calls: ExecutedToolCall[];
  rounds: number;
  injected_memory_count: number;
  injected_skill_name: string | null;
  conversation_id: string | null;
  conversation_created: boolean;
}

// ============================================================
// AI 流式输出（v2.26.0 / T-3093-7）
// ============================================================

/**
 * 流式事件类型（v2.26.0 / T-3093-7）
 *
 * 通过 Tauri 2.x `Channel<AiStreamEvent>` 从后端推送到前端。
 * 严格对应后端 `commands::ai::AiStreamEvent`（serde tag = "type", rename_all = "snake_case"）。
 *
 * ## 事件序列
 * 1. `started` — 流式开始
 * 2. `text_delta ×N` — 主回复文本增量
 * 3. `reasoning_delta ×N` — 推理增量（DeepSeek R1 / o1）
 * 4. `tool_call_delta ×N` — 工具调用参数增量（按 index 累积）
 * 5. `tool_started` — 工具开始执行
 * 6. `tool_finished` — 工具完成
 * 7. `done` — 正常完成（含完整 ChatOutput）
 * 8. `aborted` — 用户中途取消
 * 9. `error` — 错误（含 code 用于分类）
 */
export type AiStreamEvent =
  | {
      type: "started";
      conversationId: string;
      model: string;
      provider: string;
    }
  | { type: "text_delta"; delta: string }
  | { type: "reasoning_delta"; delta: string }
  | {
      type: "tool_call_delta";
      index: number;
      id: string | null;
      name: string | null;
      argsDelta: string | null;
    }
  | {
      type: "tool_started";
      id: string;
      name: string;
      args: unknown;
    }
  | {
      type: "tool_finished";
      id: string;
      name: string;
      success: boolean;
      preview: string;
      error: string | null;
    }
  | { type: "done"; output: ChatOutput }
  | { type: "aborted" }
  | { type: "error"; message: string; code: string };

/**
 * 流式错误码（v2.26.0 / T-3093-7）
 *
 * 来自后端 `commands::ai::classify_error` 分类。前端用此判断 toast / 重试 / 切配置。
 */
export type AiStreamErrorCode =
  | "auth"
  | "rate_limit"
  | "timeout"
  | "network"
  | "parse"
  | "max_rounds"
  | "unknown";

/**
 * 单条 assistant 消息的流式累积状态（v2.26.0 / T-3093-7）
 *
 * UI 渲染时按 `streamState` 分支：
 * - `idle` — 静态消息（流式结束后转为 idle）
 * - `streaming` — 正在累积 text_delta
 * - `aborted` — 用户中途取消（保留已累积内容）
 * - `error` — 流式出错
 */
export type StreamMessageState = "idle" | "streaming" | "aborted" | "error";

/**
 * 工具调用块（流式过程中累积；用于 UI 工具卡片展示）
 *
 * - 由多个 `tool_call_delta` 累积 args 字符串 → 解析为 `args`
 * - `tool_started` 时初始化 `startAt`
 * - `tool_finished` 时填充 `success` / `preview` / `error` / `durationMs`
 */
export interface StreamToolBlock {
  id: string;
  name: string;
  argsText: string;
  args: unknown;
  status: "accumulating" | "running" | "success" | "failed";
  startAt?: number;
  finishAt?: number;
  durationMs?: number;
  preview?: string;
  error?: string | null;
}

/**
 * 流式会话状态（v2.26.0 / T-3093-7）
 *
 * 挂在 `useAIStore` 上，记录当前正在进行的流式生成。`isStreaming=true` 时
 * UI 渲染「停止」按钮；用户点击后调 `ai_chat_cancel(conversationId)` 触发 Aborted。
 */
export interface ChatStreamSession {
  conversationId: string;
  model: string;
  provider: string;
  /** 当前 assistant 消息的本地 ID（用于在 messages 数组中定位更新） */
  assistantMessageId: string;
  startedAt: number;
  /** 已累积文本（实时显示） */
  text: string;
  /** 已累积推理（折叠面板） */
  reasoning: string;
  /** 工具调用块（按 id 索引） */
  toolBlocks: Record<string, StreamToolBlock>;
  /** 工具调用顺序（用于 UI 卡片排序） */
  toolOrder: string[];
}
