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
  skill_trigger: string | null;
  created_at: string;
}

export interface AiMessageInput {
  role: MessageRole;
  content: string;
  tool_calls?: ToolCall[] | null;
  tool_call_id?: string | null;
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
