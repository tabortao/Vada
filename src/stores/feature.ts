import { create } from "zustand";

export type TaskViewKey = "all" | "inbox" | "today" | "week" | "doing";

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
