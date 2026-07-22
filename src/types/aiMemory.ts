/**
 * AI 助理类型定义（v2.11.0 T-3003）
 *
 * 包含：
 * - AiMemory：长期记忆 DTO（与 Rust `ai_memory::AiMemory` 对齐）
 * - AiMemoryInput / AiMemoryUpdate：CRUD 入参
 * - AiMemoryFilter：列表过滤
 * - AiMemoryKindStats：按类别统计
 * - AiMemoryPromptItem：自动注入项
 * - AiMemoryMeta：系统元信息（kinds / sources / 注入上限）
 */

/** 记忆类别 */
export type AiMemoryKind = "preference" | "habit" | "project" | "user_info" | "custom";

/** 记忆来源 */
export type AiMemorySource = "user" | "ai" | "system";

/** 单条记忆 */
export interface AiMemory {
  id: string;
  kind: AiMemoryKind | string;
  key: string;
  content: string;
  source: AiMemorySource | string;
  /** 0.0 - 1.0 */
  importance: number;
  /** 0 = 禁用，1 = 启用 */
  enabled: number;
  tags: string[] | null;
  use_count: number;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
}

/** 创建入参 */
export interface AiMemoryInput {
  kind: AiMemoryKind | string;
  key: string;
  content: string;
  source?: AiMemorySource | string;
  importance?: number;
  enabled?: number;
  tags?: string[] | null;
}

/** 部分更新入参 */
export interface AiMemoryUpdate {
  content?: string;
  source?: AiMemorySource | string;
  importance?: number;
  enabled?: number;
  /** 双 Option：undefined=不改；null=清空；[]=设置为空数组 */
  tags?: string[] | null;
}

/** 列表过滤 */
export interface AiMemoryFilter {
  kind?: AiMemoryKind | string;
  enabled?: number;
  keyword?: string;
  conversation_id?: string;
}

/** 按类别统计（侧边栏用） */
export interface AiMemoryKindStats {
  kind: string;
  count: number;
  enabled_count: number;
}

/** 自动注入的轻量项 */
export interface AiMemoryPromptItem {
  id: string;
  kind: string;
  key: string;
  content: string;
  importance: number;
  tags: string[] | null;
}

/** 记忆系统元信息 */
export interface AiMemoryMeta {
  kinds: string[];
  sources: string[];
  max_inject_count: number;
  max_inject_chars: number;
}

/** 类别中文显示名 */
export const MEMORY_KIND_LABELS: Record<string, string> = {
  preference: "偏好",
  habit: "习惯",
  project: "项目",
  user_info: "用户",
  custom: "自定义",
};

/** 类别颜色（与设置 UI 风格统一） */
export const MEMORY_KIND_COLORS: Record<string, string> = {
  preference: "#5B5BD6", // 主色
  habit: "#10B981",      // 绿
  project: "#F59E0B",    // 橙
  user_info: "#EC4899",  // 粉
  custom: "#6B7280",     // 灰
};
