// AIAssistantPanelContent 流式集成测试
//
// v2.26.0 / T-3093-9 覆盖：
// 1. 流式开始时停止按钮显示，发送按钮隐藏
// 2. text_delta 派发 → assistant 消息 content 增长
// 3. tool_finished 派发 → 工具卡片渲染
// 4. 用户点击停止 → 调 ai_chat_cancel + 状态清空
// 5. 错误事件 → assistant 消息 streamState=error
//
// 说明：与 T-3022 焦点测试共享 mock 模式（mock 所有外部依赖），
// 这里额外 mock useChatStream 以便直接派发事件到 store，避开真实 invoke / Channel。

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { act } from "react-dom/test-utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// ---- 收集 invoke 风格的 ai_chat_stream 调用（fire-and-forget 后由 mock channel 处理） ----
const invokeCalls: Array<{ cmd: string; args: unknown }> = [];
let mockChannelHandler: ((evt: unknown) => void) | null = null;

vi.mock("@/lib/tauri", () => ({
  call: vi.fn(async (cmd: string, args: unknown) => {
    invokeCalls.push({ cmd, args });
    if (cmd === "ai_chat_stream" && args && typeof args === "object") {
      const a = args as { onEvent?: { onmessage?: (evt: unknown) => void } };
      if (a.onEvent?.onmessage) {
        mockChannelHandler = a.onEvent.onmessage;
      }
    }
    return null;
  }),
}));

vi.mock("@tauri-apps/api/core", () => ({
  Channel: class {
    onmessage: ((evt: unknown) => void) | null = null;
    constructor(handler?: (evt: unknown) => void) {
      this.onmessage = handler ?? null;
    }
  },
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
  useCreateConversation: () => ({
    mutateAsync: vi.fn().mockResolvedValue({ id: "new-conv" }),
  }),
  useConversationMessages: () => ({ data: undefined }),
}));

vi.mock("@/stores/feature", async () => {
  // 通过 importActual 获取真实 store（test 文件其他位置会通过 useAIStore 访问同一单例）
  const actual = await vi.importActual<typeof import("@/stores/feature")>("@/stores/feature");
  return { useAIStore: actual.useAIStore };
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

// 子组件 mock（不渲染实际内容，避免引入 store 依赖）
vi.mock("@/components/features/ai/AIConversationList", () => ({
  AIConversationList: () => <div data-testid="ai-conv-list" />,
}));
vi.mock("@/components/features/ai/Markdown", () => ({
  Markdown: ({ content, streaming }: { content: string; streaming?: boolean }) => (
    <div data-testid={streaming ? "markdown-streaming" : "markdown-static"}>{content}</div>
  ),
}));
vi.mock("@/components/features/ai/SkillCommandPalette", () => ({
  SkillCommandPalette: () => <div />,
}));

import { AIAssistantPanelContent } from "../AIAssistantPanelContent";
import { useAIStore } from "@/stores/feature";

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

/**
 * 派发一个流式事件到 mock channel（驱动 useChatStream 的 onmessage 回调）
 */
function emitEvent(evt: unknown) {
  if (!mockChannelHandler) {
    throw new Error("Channel handler 尚未注册；请先触发发送");
  }
  mockChannelHandler(evt);
}

/**
 * 通过 UI 触发一次发送（自动等待 channel handler 注册）
 */
async function sendViaUI(text: string) {
  const input = screen.getByTestId("ai-input") as HTMLTextAreaElement;
  // 触发受控 input onChange
  fireEvent.change(input, { target: { value: text } });
  fireEvent.click(screen.getByTestId("ai-send"));
  // 等 send 内部调 invoke 拿到 channel handler
  await waitFor(() => {
    expect(mockChannelHandler).not.toBeNull();
  });
  // 给一个 microtask 让 onmessage 挂上
  await act(async () => {
    await Promise.resolve();
  });
}

function resetStore() {
  useAIStore.setState({
    currentConversationId: null,
    messages: [],
    loading: false,
    stream: null,
    lastStreamError: null,
  });
}

beforeEach(() => {
  invokeCalls.length = 0;
  mockChannelHandler = null;
  resetStore();
});

describe("AIAssistantPanelContent - v2.26.0 / T-3093-9 流式 UI", () => {
  it("点击发送后：流式开始 → 停止按钮显示，发送按钮隐藏", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("hi");

    // 此时 store.loading=true，isStreaming=true
    // 流式开始后，发送按钮被替换为停止按钮
    await waitFor(() => {
      expect(screen.queryByTestId("ai-send")).toBeNull();
      expect(screen.getByTestId("ai-stop")).toBeInTheDocument();
    });
    // Textarea 应被禁用
    const input = screen.getByTestId("ai-input") as HTMLTextAreaElement;
    expect(input.disabled).toBe(true);
  });

  it("text_delta 派发 → assistant 消息 content 实时累积", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("hi");

    // 派发 started + 4 个 text_delta
    await act(async () => {
      emitEvent({
        type: "started",
        conversationId: "new-conv",
        model: "gpt-4o-mini",
        provider: "openai",
      });
      emitEvent({ type: "text_delta", delta: "Hel" });
      emitEvent({ type: "text_delta", delta: "lo" });
      emitEvent({ type: "text_delta", delta: ", " });
      emitEvent({ type: "text_delta", delta: "world!" });
    });

    // 验证 store 中 assistant 消息 content 是累积结果
    const s = useAIStore.getState();
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.content).toBe("Hello, world!");
    expect(assistant?.streamState).toBe("streaming");
  });

  it("tool_finished 派发 → 工具卡片渲染（紧凑内嵌）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("echo");

    await act(async () => {
      emitEvent({
        type: "started",
        conversationId: "new-conv",
        model: "m",
        provider: "p",
      });
      // 工具参数跨 2 帧累积
      emitEvent({
        type: "tool_call_delta",
        index: 0,
        id: "call_1",
        name: "create_task",
        argsDelta: '{"title":',
      });
      emitEvent({
        type: "tool_call_delta",
        index: 0,
        id: "call_1",
        name: null,
        argsDelta: '"hi"}',
      });
      // 工具开始
      emitEvent({
        type: "tool_started",
        id: "call_1",
        name: "create_task",
        args: { title: "hi" },
      });
      // 工具完成
      emitEvent({
        type: "tool_finished",
        id: "call_1",
        name: "create_task",
        success: true,
        preview: '{"id":"t1"}',
        error: null,
      });
    });

    // 工具卡片渲染
    const toolCard = screen.getByTestId("ai-tool-card-call_1");
    expect(toolCard).toBeInTheDocument();
    // 工具名
    expect(toolCard.textContent).toContain("create_task");
  });

  it("用户点停止 → 调 ai_chat_cancel + stream 清空", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("hi");

    // 流式开始后点停止
    await act(async () => {
      emitEvent({
        type: "started",
        conversationId: "new-conv",
        model: "m",
        provider: "p",
      });
    });

    // 验证停止按钮存在
    const stopBtn = screen.getByTestId("ai-stop");
    expect(stopBtn).toBeInTheDocument();

    // 点击
    fireEvent.click(stopBtn);
    // 模拟后端响应 Aborted
    await act(async () => {
      emitEvent({ type: "aborted" });
    });

    // 验证 ai_chat_cancel 被调
    const cancelCall = invokeCalls.find((c) => c.cmd === "ai_chat_cancel");
    expect(cancelCall).toBeTruthy();
    expect((cancelCall!.args as { conversationId: string }).conversationId).toBe("new-conv");

    // store 状态：aborted
    const assistant = useAIStore.getState().messages.find((m) => m.role === "assistant");
    expect(assistant?.streamState).toBe("aborted");

    // 流式结束后，发送按钮恢复
    await waitFor(() => {
      expect(screen.queryByTestId("ai-send")).toBeInTheDocument();
    });
  });

  it("error 事件 → assistant 消息 streamState=error + lastStreamError 记录", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("hi");

    await act(async () => {
      emitEvent({
        type: "started",
        conversationId: "new-conv",
        model: "m",
        provider: "p",
      });
      emitEvent({ type: "error", message: "401 Unauthorized", code: "auth" });
    });

    const s = useAIStore.getState();
    expect(s.lastStreamError).toEqual({ message: "401 Unauthorized", code: "auth" });
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.streamState).toBe("error");
    // 流式结束后 isStreaming=false → 发送按钮恢复
    await waitFor(() => {
      expect(screen.queryByTestId("ai-send")).toBeInTheDocument();
    });
  });
});
