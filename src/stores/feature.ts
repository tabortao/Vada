import { create } from "zustand";

/**
 * 任务台视图键
 *
 * v2.18.0 扩展：新增 `completed`（已完成）和 `trash`（垃圾桶）两个底部视图，
 * 学习滴答清单的"已完成 + 垃圾桶"模式。
 *
 * - `all`        全部任务（active 类）
 * - `inbox`      收件箱
 * - `today`      今天
 * - `week`       本周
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

interface AIUIState {
  /** v2.11.0 T-3005：当前激活会话 ID（null = 内存临时会话） */
  currentConversationId: string | null;
  messages: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  loading: boolean;
  setCurrentConversationId: (id: string | null) => void;
  setMessages: (msgs: AIUIState["messages"]) => void;
  appendMessage: (msg: AIUIState["messages"][number]) => void;
  setLoading: (v: boolean) => void;
  clear: () => void;
}

export const useAIStore = create<AIUIState>((set) => ({
  currentConversationId: null,
  messages: [],
  loading: false,
  setCurrentConversationId: (id) => set({ currentConversationId: id }),
  setMessages: (messages) => set({ messages }),
  appendMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),
  setLoading: (loading) => set({ loading }),
  clear: () => set({ messages: [], currentConversationId: null }),
}));
