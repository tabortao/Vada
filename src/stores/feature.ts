import { create } from "zustand";
import type { ChatStreamSession, StreamMessageState, StreamToolBlock } from "@/types/ai";

/**
 * 任务台视图键
 *
 * v2.18.0 扩展：新增 `completed`（已完成）和 `trash`（垃圾桶）两个底部视图，
 * 学习滴答清单的"已完成 + 垃圾桶"模式。
 *
 * - `all`        全部任务（active 类）
 * - `inbox`      收件箱
 * - `today`      今天
 * - `week`      本周
 * - `doing`      进行中
 * - `completed`  v2.18.0：已完成（status='done'，按完成时间倒序、按日期分组）
 * - `trash`      v2.18.0：垃圾桶（deleted_at 非空，可恢复/永久删除/清空）
 */
export type TaskViewKey = "all" | "inbox" | "today" | "week" | "doing" | "completed" | "trash";

interface TasksUIState {
  view: TaskViewKey;
  setView: (v: TaskViewKey) => void;
}

export const useTasksUIStore = create<TasksUIState>((set) => ({
  view: "all",
  setView: (view) => set({ view }),
}));

interface ProjectsUIState {
  /** 当前选中项目 ID（用于二级面板） */
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
}

export const useProjectsUIStore = create<ProjectsUIState>((set) => ({
  selectedId: null,
  setSelectedId: (selectedId) => set({ selectedId }),
}));

// ============================================================
// AI 流式状态消息（v2.26.0 / T-3093-7）
// ============================================================

/**
 * 单条消息的扩展结构（v2.26.0 / T-3093-7）
 *
 * 在原 `{ role, content }` 基础上加：
 * - `id` — 本地唯一 ID（用于 React key + 流式更新定位）
 * - `streamState` — 流式状态
 * - `reasoning` — 推理内容（DeepSeek R1 / o1）
 * - `toolBlocks` — 此消息内嵌的工具调用块（按 id 索引）
 * - `toolOrder` — 工具调用顺序
 */
export interface AIMessageUI {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  /** v2.26.0：流式状态（idle = 静态；streaming = 正在累积；aborted/error = 终态） */
  streamState: StreamMessageState;
  /** v2.26.0：推理内容（折叠面板显示） */
  reasoning?: string;
  /** v2.26.0：工具调用块（按 id 索引） */
  toolBlocks?: Record<string, StreamToolBlock>;
  /** v2.26.0：工具调用顺序 */
  toolOrder?: string[];
}

interface AIUIState {
  /** v2.11.0 T-3005：当前激活会话 ID（null = 内存临时会话） */
  currentConversationId: string | null;
  /** v2.26.0：消息列表（含流式状态） */
  messages: AIMessageUI[];
  /** v2.26.0：是否正在流式生成中 */
  loading: boolean;
  /** v2.26.0：当前流式会话状态（loading=true 时必有；非流式时为 null） */
  stream: ChatStreamSession | null;
  /** v2.26.0：最后一次流式错误（错误事件 / 取消事件） */
  lastStreamError: { message: string; code: string } | null;
  // ---- 基础 actions ----
  setCurrentConversationId: (id: string | null) => void;
  setMessages: (msgs: AIMessageUI[]) => void;
  appendMessage: (msg: AIMessageUI) => void;
  setLoading: (v: boolean) => void;
  clear: () => void;
  // ---- v2.26.0 流式 actions ----
  /** 发起流式（init session + push 空 assistant 消息） */
  startStream: (params: {
    conversationId: string;
    model: string;
    provider: string;
    userMessage: string;
  }) => string; // 返回 assistantMessageId
  /** 累积 text_delta / reasoning_delta */
  appendDelta: (params: { kind: "text" | "reasoning"; delta: string }) => void;
  /** 处理 tool_call_delta：累积 args 字符串 / 初始化 toolBlock */
  updateToolDelta: (params: {
    index: number;
    id: string | null;
    name: string | null;
    argsDelta: string | null;
  }) => string | null; // 返回 tool block id（可能新建）
  /** 标记工具开始执行（status=running + startAt） */
  markToolStarted: (id: string, args: unknown) => void;
  /** 标记工具完成（status=success/failed + durationMs） */
  markToolFinished: (params: {
    id: string;
    success: boolean;
    preview: string;
    error: string | null;
  }) => void;
  /** 流式成功完成（text 已是 final reply） */
  finishStream: (params: { finalReply: string }) => void;
  /** 用户中途取消（stream 保留已累积内容，状态置 aborted） */
  abortStream: () => void;
  /** 流式错误（清空 session + 记录错误） */
  failStream: (params: { message: string; code: string }) => void;
}

/**
 * 构造本地唯一 ID（v2.26.0 / T-3093-7）
 *
 * 用于 messages / toolBlocks 数组的 React key 与定位。
 * 不需要真 UUID（前端不跨设备），`crypto.randomUUID()` 优先，回退 timestamp+random。
 */
function localId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const useAIStore = create<AIUIState>((set, get) => ({
  currentConversationId: null,
  messages: [],
  loading: false,
  stream: null,
  lastStreamError: null,

  // ---- 基础 actions ----
  setCurrentConversationId: (id) => set({ currentConversationId: id }),
  setMessages: (messages) => set({ messages }),
  appendMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),
  setLoading: (v) => set({ loading: v }),
  clear: () =>
    set({
      messages: [],
      currentConversationId: null,
      loading: false,
      stream: null,
      lastStreamError: null,
    }),

  // ---- v2.26.0 流式 actions ----
  startStream: ({ conversationId, model, provider, userMessage }) => {
    const assistantId = localId();
    const now = Date.now();
    const userMsg: AIMessageUI = {
      id: localId(),
      role: "user",
      content: userMessage,
      streamState: "idle",
    };
    const assistantMsg: AIMessageUI = {
      id: assistantId,
      role: "assistant",
      content: "",
      streamState: "streaming",
      reasoning: "",
      toolBlocks: {},
      toolOrder: [],
    };
    set((s) => ({
      currentConversationId: conversationId,
      loading: true,
      stream: {
        conversationId,
        model,
        provider,
        assistantMessageId: assistantId,
        startedAt: now,
        text: "",
        reasoning: "",
        toolBlocks: {},
        toolOrder: [],
      },
      lastStreamError: null,
      messages: [...s.messages, userMsg, assistantMsg],
    }));
    return assistantId;
  },

  appendDelta: ({ kind, delta }) => {
    set((s) => {
      if (!s.stream) return s;
      const stream = { ...s.stream };
      if (kind === "text") {
        stream.text = stream.text + delta;
      } else {
        stream.reasoning = stream.reasoning + delta;
      }
      // 同步到对应 assistant 消息
      const messages = s.messages.map((m) => {
        if (m.id !== stream.assistantMessageId) return m;
        if (kind === "text") {
          return { ...m, content: m.content + delta };
        }
        return { ...m, reasoning: (m.reasoning ?? "") + delta };
      });
      return { stream, messages };
    });
  },

  updateToolDelta: ({ id, name, argsDelta }) => {
    let newBlockId: string | null = null;
    set((s) => {
      if (!s.stream) return s;
      const stream = { ...s.stream };
      const toolBlocks = { ...stream.toolBlocks };
      // 决定用哪个 id：优先用后端传 id；否则按 index 找（如果不存在则新建）
      const blockId = id ?? findToolIdByIndex(stream, stream.toolOrder.length);
      if (!toolBlocks[blockId]) {
        // 新建
        toolBlocks[blockId] = {
          id: blockId,
          name: name ?? "tool",
          argsText: "",
          args: null,
          status: "accumulating",
        };
        stream.toolOrder = [...stream.toolOrder, blockId];
        newBlockId = blockId;
      } else if (name) {
        // 更新 name（首帧 name 可能为空，后续填充）
        toolBlocks[blockId] = { ...toolBlocks[blockId], name };
      }
      if (argsDelta) {
        const newArgsText = toolBlocks[blockId].argsText + argsDelta;
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(newArgsText);
        } catch {
          // args 还未完整，保持 null
        }
        toolBlocks[blockId] = {
          ...toolBlocks[blockId],
          argsText: newArgsText,
          args: parsed,
        };
      }
      stream.toolBlocks = toolBlocks;
      // 同步到 messages
      const messages = s.messages.map((m) => {
        if (m.id !== stream.assistantMessageId) return m;
        return { ...m, toolBlocks, toolOrder: stream.toolOrder };
      });
      return { stream, messages };
    });
    return newBlockId;
  },

  markToolStarted: (id, args) => {
    set((s) => {
      if (!s.stream) return s;
      const toolBlocks = { ...s.stream.toolBlocks };
      const existing = toolBlocks[id];
      if (!existing) return s;
      toolBlocks[id] = {
        ...existing,
        status: "running",
        args: args ?? existing.args,
        startAt: Date.now(),
      };
      const stream = { ...s.stream, toolBlocks };
      const messages = s.messages.map((m) =>
        m.id === stream.assistantMessageId ? { ...m, toolBlocks } : m,
      );
      return { stream, messages };
    });
  },

  markToolFinished: ({ id, success, preview, error }) => {
    set((s) => {
      if (!s.stream) return s;
      const toolBlocks = { ...s.stream.toolBlocks };
      const existing = toolBlocks[id];
      if (!existing) return s;
      const now = Date.now();
      const startAt = existing.startAt ?? now;
      toolBlocks[id] = {
        ...existing,
        status: success ? "success" : "failed",
        preview,
        error,
        finishAt: now,
        durationMs: now - startAt,
      };
      const stream = { ...s.stream, toolBlocks };
      const messages = s.messages.map((m) =>
        m.id === stream.assistantMessageId ? { ...m, toolBlocks } : m,
      );
      return { stream, messages };
    });
  },

  finishStream: ({ finalReply }) => {
    set((s) => {
      if (!s.stream) return s;
      const messages = s.messages.map((m) =>
        m.id === s.stream!.assistantMessageId
          ? { ...m, content: finalReply, streamState: "idle" as const }
          : m,
      );
      return { messages, loading: false, stream: null };
    });
  },

  abortStream: () => {
    set((s) => {
      if (!s.stream) return s;
      const messages = s.messages.map((m) =>
        m.id === s.stream!.assistantMessageId
          ? { ...m, streamState: "aborted" as const }
          : m,
      );
      return { messages, loading: false, stream: null };
    });
  },

  failStream: ({ message, code }) => {
    set((s) => {
      if (!s.stream) {
        return { lastStreamError: { message, code } };
      }
      // v2.26.6 / T-3099：把错误文案写入 assistant 消息 content，确保错误"看得见"
      // - 之前：只置 streamState=error，content 仍为空 → 用户看到空气泡 = "无回复"
      // - 现在：content = "⚠️ AI 回复失败：<后端错误>"，配合 MessageBubble 红色样式
      // - 根因背景：v2.26.5 迁移 0020 未登记导致后端报错被静默吞掉，排查 5 个版本
      const errorContent = `⚠️ AI 回复失败：${message}`;
      const messages = s.messages.map((m) =>
        m.id === s.stream!.assistantMessageId
          ? { ...m, content: errorContent, streamState: "error" as const }
          : m,
      );
      return {
        messages,
        loading: false,
        stream: null,
        lastStreamError: { message, code },
      };
    });
    // 防止 s.stream 检查后被 consume 的 lint 警告
    void get();
  },
}));

/**
 * 按 index 查找已存在的 tool block（v2.26.0 / T-3093-7）
 *
 * 流式早期 LLM 可能不传 id（仅按 index 顺序），需要在 `toolOrder[index]` 兜底。
 */
function findToolIdByIndex(session: ChatStreamSession, index: number): string {
  if (index < session.toolOrder.length) {
    return session.toolOrder[index];
  }
  return localId();
}
