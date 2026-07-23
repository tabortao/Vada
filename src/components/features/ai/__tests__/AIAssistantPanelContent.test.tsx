// AIAssistantPanelContent 组件测试
//
// 当前覆盖：
// - **T-3022 / v2.11.11**：AI 助理面板 mount 时主输入框自动获得焦点
//   （行为：用户首次打开 / 关闭后重新打开 → 光标自动定位到 ai-input）
//
// 说明：AIAssistantPanelContent 依赖较多（Tauri IPC / TanStack Query / Zustand / 子组件），
// 完整测试套件在 M3 阶段补齐，本测试只验证 T-3022 焦点行为。

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// ---- mock 所有外部依赖 ----

vi.mock("@/lib/tauri", () => ({
  call: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: { active_ai: "openai", ai_privacy_mode: false } }),
}));

vi.mock("@/hooks/useTasks", () => ({
  useTasks: () => ({ data: [] }),
}));

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: [] }),
}));

vi.mock("@/hooks/useAiConversations", () => ({
  useConversations: () => ({ data: [] }),
  useCreateConversation: () => ({ mutateAsync: vi.fn() }),
  useConversationMessages: () => ({ data: undefined }),
}));

vi.mock("@/stores/feature", () => {
  const state = {
    messages: [],
    loading: false,
    currentConversationId: null,
    appendMessage: vi.fn(),
    setLoading: vi.fn(),
    clear: vi.fn(),
    setCurrentConversationId: vi.fn(),
    setMessages: vi.fn(),
  };
  // Zustand 风格：useStore() 返回整个 state；useStore(selector) 调用 selector
  const useAIStore = ((selector?: (s: typeof state) => unknown) =>
    selector ? selector(state) : state) as typeof import("@/stores/feature").useAIStore;
  return { useAIStore };
});

vi.mock("@/stores/ui", () => {
  const state = { aiPanelOpen: true };
  const useUIStore = ((selector?: (s: typeof state) => unknown) =>
    selector ? selector(state) : state) as typeof import("@/stores/ui").useUIStore;
  return { useUIStore };
});

vi.mock("@/lib/ai_context", () => ({
  buildAiContext: vi.fn().mockReturnValue(""),
}));

// 子组件 mock（不渲染实际内容）
vi.mock("@/components/features/ai/AIConversationList", () => ({
  AIConversationList: () => <div data-testid="ai-conv-list" />,
}));
vi.mock("@/components/features/ai/Markdown", () => ({
  Markdown: () => <div />,
}));
vi.mock("@/components/features/ai/SkillCommandPalette", () => ({
  SkillCommandPalette: () => <div />,
}));

import { AIAssistantPanelContent } from "../AIAssistantPanelContent";

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe("AIAssistantPanelContent - T-3022 焦点行为", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("T-3022：mount 后 ai-input 自动获得焦点（用户可立即键入）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    const input = screen.getByTestId("ai-input") as HTMLTextAreaElement;
    // setTimeout 0 后才会 focus
    await waitFor(() => {
      expect(document.activeElement).toBe(input);
    });
  });
});
