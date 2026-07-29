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

// v2.26.5 / T-3098：可覆盖的 mock useConversationMessages 返回值
// 用 vi.hoisted 提升到模块顶部，确保 vi.mock 工厂闭包能访问
const { mockUseConversationMessagesReturn } = vi.hoisted(() => ({
  mockUseConversationMessagesReturn: { data: undefined as unknown },
}));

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
  // v2.26.5 / T-3098：返回可变 mock，让测试用例可覆盖 data
  useConversationMessages: () => mockUseConversationMessagesReturn,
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
  // v2.26.5 / T-3098：重置 mock 的 conversation messages
  mockUseConversationMessagesReturn.data = undefined;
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

  // v2.26.6 / T-3099：错误可见性回归测试
  //
  // 背景：v2.26.5 的"无回复"症状根因是迁移 0020 未登记 → 后端 build_chat_context
  // 报错 → ai_chat_stream 返回 Err → 前端 failStream 把 assistant 气泡置空（错误被
  // 静默吞掉）。用户看到空气泡 = "无回复"，无法定位真实错误。
  //
  // v2.26.6 修复：failStream 把错误文案写入 assistant.content + MessageBubble 给
  // error 状态加红色样式 + testid，确保任何后端错误都"看得见"。
  it("v2.26.6：error 事件 → assistant 气泡显示错误文案（不再静默空气泡）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("hi");

    await act(async () => {
      emitEvent({
        type: "started",
        conversationId: "new-conv",
        model: "m",
        provider: "p",
      });
      emitEvent({
        type: "error",
        message: "AI 流式接口返回 401 Unauthorized",
        code: "auth",
      });
    });

    // store：assistant 消息 content 被填入错误文案（不再为空空气泡）
    const s = useAIStore.getState();
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.content).toContain("AI 回复失败");
    expect(assistant?.content).toContain("401 Unauthorized");
    expect(assistant?.streamState).toBe("error");

    // UI：错误气泡可见（有错误标识 testid），不再是无内容空气泡
    await waitFor(() => {
      expect(screen.getByTestId("ai-msg-error")).toBeInTheDocument();
    });
  });
});

// =================================================================
// v2.26.5 / T-3098：reasoning 持久化 + 边沿触发（流式期间展开 / 结束后**自动折叠**）
// =================================================================
//
// 验证：
// 1. 从 DB 加载消息时 reasoning 字段被正确加载（修复"消失"问题）
// 2. 历史消息（streamState=idle）默认折叠 + summary 显示字数
// 3. 流式开始 → 强制展开
// 4. 流式结束 → 自动折叠（v2.26.5 行为变更：从 v2.26.4 的"保持状态"改为"自动折叠"）
// 5. 用户可手动展开 / 折叠（用户主动选择优先）
// 6. 流式期间用户手动折叠后，流式结束仍保持折叠（尊重用户主动选择）
//
// ## 设计历史
// - v2.26.0 / T-3093-9 初版：默认折叠，无自动展开/折叠
// - v2.26.1 / T-3094-3：默认折叠 + 边沿触发（展开 + 折叠）— 用户反馈"看不到"
// - v2.26.2 / T-3095-1：默认展开 — 用户反馈"太占空间"
// - v2.26.3 / T-3096-2：回归 v2.26.1 设计 — 用户又反馈"看不到"
// - v2.26.4 / T-3097-1：混合方案（流式结束保持状态）— 用户反馈"看起来消失"
// - v2.26.5 / T-3098：**最终方案**（持久化 + 流式结束自动折叠 + section 始终可见）
//   - 根因：v2.26.0~v2.26.4 的 reasoning **未持久化**到 DB，refetch 后被空值覆盖
//   - 修复：DB 列 + 写入 + 读出 + section 始终按 `hasReasoning` 渲染

describe("AIAssistantPanelContent - v2.26.5 / T-3098 reasoning 持久化 + 结束后自动折叠", () => {
  beforeEach(() => {
    resetStore();
  });

  it("从 DB 加载历史消息时 reasoning 字段被正确填充（修复「消失」问题）", async () => {
    // v2.26.5 / T-3098：useConversationMessages 返回的 AiMessage.reasoning 必须被加载到 store
    // 通过覆盖 mockUseConversationMessagesReturn.data 模拟带 reasoning 的历史消息
    mockUseConversationMessagesReturn.data = [
      {
        id: "msg-1",
        conversation_id: "conv-1",
        role: "user",
        content: "你好",
        tool_calls: null,
        tool_call_id: null,
        reasoning: null,
        skill_trigger: null,
        created_at: "2026-07-29T10:00:00Z",
      },
      {
        id: "msg-2",
        conversation_id: "conv-1",
        role: "assistant",
        content: "你好！",
        tool_calls: null,
        tool_call_id: null,
        // v2.26.5 / T-3098 关键：DB 加载的 reasoning 不为 null
        reasoning: "用户问好 → 回复问候",
        skill_trigger: null,
        created_at: "2026-07-29T10:00:01Z",
      },
    ];

    // 切到 conv-1
    act(() => {
      useAIStore.setState({ currentConversationId: "conv-1" });
    });

    render(<AIAssistantPanelContent />, { wrapper: wrap() });

    // 等 useEffect 触发 DB 加载
    await waitFor(() => {
      const msgs = useAIStore.getState().messages;
      expect(msgs.length).toBe(2);
    });

    // 关键断言：assistant 消息的 reasoning 已从 DB 加载
    const msgs = useAIStore.getState().messages;
    const assistant = msgs.find((m) => m.role === "assistant");
    expect(assistant?.reasoning).toBe("用户问好 → 回复问候");

    // 清理：恢复 mock 默认值
    mockUseConversationMessagesReturn.data = undefined;
  });

  it("历史消息（streamState=idle）默认 reasoning 折叠 (details open=false) + summary 显示字数", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });

    // 推一条带 reasoning 的 assistant 消息，初始 streamState=idle（已结束）
    act(() => {
      useAIStore.setState({
        messages: [
          {
            id: "m1",
            role: "assistant",
            content: "最终回复",
            streamState: "idle",
            reasoning: "思考过程：先 list_projects...",
            toolBlocks: {},
            toolOrder: [],
          },
        ],
      });
    });
    // v2.26.5：默认折叠（summary 可见 + 内容折叠）
    const details0 = await screen.findByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    expect(details0.open).toBe(false);

    // summary 强化文案（"查看 · 12 字"）
    const summary = details0.querySelector("summary") as HTMLElement;
    expect(summary.textContent).toContain("思考过程");
    expect(summary.textContent).toContain("查看");
    expect(summary.textContent).toContain("字");
  });

  it("用户点击 summary → 展开 reasoning", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });

    act(() => {
      useAIStore.setState({
        messages: [
          {
            id: "m1",
            role: "assistant",
            content: "最终回复",
            streamState: "idle",
            reasoning: "思考过程：先 list_projects...",
            toolBlocks: {},
            toolOrder: [],
          },
        ],
      });
    });
    const details0 = await screen.findByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    expect(details0.open).toBe(false);

    // 用户点击 summary → 展开
    const summary = details0.querySelector("summary") as HTMLElement;
    fireEvent.click(summary);
    expect(details0.open).toBe(true);
    // 展开后 summary 显示「收起」
    expect(summary.textContent).toContain("收起");
  });

  it("流式开始时 reasoning 强制展开 (即使之前被用户手动折叠)", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });

    // 推一条带 reasoning 的历史消息
    act(() => {
      useAIStore.setState({
        messages: [
          {
            id: "m1",
            role: "assistant",
            content: "最终回复",
            streamState: "idle",
            reasoning: "思考过程：先 list_projects...",
            toolBlocks: {},
            toolOrder: [],
          },
        ],
      });
    });
    // 默认折叠
    const details0 = await screen.findByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    expect(details0.open).toBe(false);

    // 模拟流式开始 → streamState=streaming → 强制展开
    await act(async () => {
      useAIStore.setState((s) => ({
        messages: s.messages.map((m) =>
          m.id === "m1" ? { ...m, streamState: "streaming" as const } : m
        ),
      }));
    });
    // 等 useEffect 触发
    await waitFor(() => {
      const details = screen.getByTestId("ai-msg-reasoning") as HTMLDetailsElement;
      expect(details.open).toBe(true);
    });
  });

  it("v2.26.5 行为变更：流式结束后 reasoning **自动折叠**（section 仍可见为 summary）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });

    // 推一条初始为 streaming 的消息
    act(() => {
      useAIStore.setState({
        messages: [
          {
            id: "m2",
            role: "assistant",
            content: "回复",
            streamState: "streaming",
            reasoning: "思考中...",
            toolBlocks: {},
            toolOrder: [],
          },
        ],
      });
    });
    // 流式期间应已展开
    const details0 = await screen.findByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    expect(details0.open).toBe(true);

    // 模拟流式结束
    await act(async () => {
      useAIStore.setState((s) => ({
        messages: s.messages.map((m) =>
          m.id === "m2" ? { ...m, streamState: "idle" as const } : m
        ),
      }));
    });
    // v2.26.5 / T-3098：流式结束后**自动折叠**为 summary（用户选择：保持折叠）
    // - reasoning 已持久化到 DB，section 仍渲染（点击可重新展开）
    // - 但默认折叠为 summary，节省对话纵向空间
    await waitFor(() => {
      const details = screen.getByTestId("ai-msg-reasoning") as HTMLDetailsElement;
      expect(details.open).toBe(false);
    });
  });

  it("v2.26.5：流式结束后折叠，但用户点击可重新展开", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });

    act(() => {
      useAIStore.setState({
        messages: [
          {
            id: "m5",
            role: "assistant",
            content: "回复",
            streamState: "streaming",
            reasoning: "思考中...",
            toolBlocks: {},
            toolOrder: [],
          },
        ],
      });
    });
    const details0 = await screen.findByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    expect(details0.open).toBe(true);

    // 流式结束 → 自动折叠
    await act(async () => {
      useAIStore.setState((s) => ({
        messages: s.messages.map((m) =>
          m.id === "m5" ? { ...m, streamState: "idle" as const } : m
        ),
      }));
    });
    await waitFor(() => {
      const details = screen.getByTestId("ai-msg-reasoning") as HTMLDetailsElement;
      expect(details.open).toBe(false);
    });

    // 用户点击 summary 重新展开
    const summary = details0.querySelector("summary") as HTMLElement;
    fireEvent.click(summary);
    expect(details0.open).toBe(true);
  });

  it("流式期间用户手动折叠后，流式结束仍保持折叠（尊重用户主动选择）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });

    // 推一条初始为 streaming 的消息
    act(() => {
      useAIStore.setState({
        messages: [
          {
            id: "m4",
            role: "assistant",
            content: "回复",
            streamState: "streaming",
            reasoning: "思考中...",
            toolBlocks: {},
            toolOrder: [],
          },
        ],
      });
    });
    // 流式期间应已展开
    const details0 = await screen.findByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    expect(details0.open).toBe(true);

    // 流式期间用户手动折叠
    const summary = details0.querySelector("summary") as HTMLElement;
    fireEvent.click(summary);
    expect(details0.open).toBe(false);

    // 模拟流式结束
    await act(async () => {
      useAIStore.setState((s) => ({
        messages: s.messages.map((m) =>
          m.id === "m4" ? { ...m, streamState: "idle" as const } : m
        ),
      }));
    });
    // v2.26.5：流式结束本应自动折叠，但用户已手动折叠 → 仍是折叠（行为一致，无副作用）
    await new Promise((r) => setTimeout(r, 50));
    const details = screen.getByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    expect(details.open).toBe(false);
  });

  it("用户手动展开后不会被流式状态变化自动折叠（用户操作优先）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });

    act(() => {
      useAIStore.setState({
        messages: [
          {
            id: "m3",
            role: "assistant",
            content: "回复",
            streamState: "idle",
            reasoning: "思考过程...",
            toolBlocks: {},
            toolOrder: [],
          },
        ],
      });
    });
    // 默认折叠
    const details0 = await screen.findByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    expect(details0.open).toBe(false);

    // 用户手动展开
    const summary = details0.querySelector("summary") as HTMLElement;
    fireEvent.click(summary);
    expect(details0.open).toBe(true);

    // 触发一次无变化的 streamState 重新渲染
    await act(async () => {
      useAIStore.setState((s) => ({
        messages: s.messages.map((m) =>
          m.id === "m3" ? { ...m, content: "新内容" } : m
        ),
      }));
    });
    // 等 useEffect 跑完
    await new Promise((r) => setTimeout(r, 50));
    const details = screen.getByTestId("ai-msg-reasoning") as HTMLDetailsElement;
    // useEffect 只在 streaming 边沿触发，不影响用户手动展开的状态
    expect(details.open).toBe(true);
  });
});

// =================================================================
// v2.26.3 / T-3096-5：handleSend 任务意图检测 + system prompt 强提示注入
// =================================================================
//
// 验证 handleSend 在用户消息含「任务创建」意图时，会动态在 system prompt
// 末尾追加 buildTaskCreateIntentReminder() 的内容。
// 不修改 user_message（保持对话历史干净）。
//
// 通过 invokeCalls 捕获 send() 调用的 ai_chat_stream 入参，校验 system 字段。

describe("AIAssistantPanelContent - v2.26.3 / T-3096-5 任务意图 → system prompt 强提示", () => {
  beforeEach(() => {
    invokeCalls.length = 0;
    mockChannelHandler = null;
    resetStore();
  });

  /**
   * 找到最后一次 ai_chat_stream 调用的 system prompt 字符串
   *
   * useChatStream 内部 call 格式：`call("ai_chat_stream", { input: ChatInput, onEvent: channel })`
   * 所以 args.input.system / args.input.user_message
   */
  function lastSystemPrompt(): string {
    const calls = invokeCalls.filter((c) => c.cmd === "ai_chat_stream");
    expect(calls.length).toBeGreaterThan(0);
    const last = calls[calls.length - 1];
    const args = last.args as { input?: { system?: string } };
    return args.input?.system ?? "";
  }

  function lastUserMessage(): string {
    const calls = invokeCalls.filter((c) => c.cmd === "ai_chat_stream");
    expect(calls.length).toBeGreaterThan(0);
    const last = calls[calls.length - 1];
    const args = last.args as { input?: { user_message?: string } };
    return args.input?.user_message ?? "";
  }

  it("任务意图（帮我创建任务：明天跑步）→ system 追加「任务意图提醒」", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("帮我创建任务：明天跑步");

    const system = lastSystemPrompt();
    // v2.26.3 / T-3096-5：必须追加 buildTaskCreateIntentReminder 内容
    expect(system).toContain("任务意图提醒");
    expect(system).toContain("create_task");
    expect(system).toContain("严禁");
    expect(system).toContain("T-3096-4");
  });

  it("任务意图（明早 7 点去跑步）→ system 追加强提示", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("明早 7 点去跑步");

    const system = lastSystemPrompt();
    expect(system).toContain("任务意图提醒");
  });

  it("任务意图（提醒我明早 8 点起床）→ system 追加强提示", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("提醒我明早 8 点起床");

    const system = lastSystemPrompt();
    expect(system).toContain("任务意图提醒");
  });

  it("非任务意图（今天天气怎么样）→ system 不追加强提示", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("今天天气怎么样");

    const system = lastSystemPrompt();
    expect(system).not.toContain("任务意图提醒");
  });

  it("查询类（今天的任务有哪些）→ system 不追加强提示（应调 list_tasks）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("今天的任务有哪些");

    const system = lastSystemPrompt();
    expect(system).not.toContain("任务意图提醒");
  });

  it("完成类（把任务 X 标为完成）→ system 不追加强提示（应调 complete_task）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    await sendViaUI("把任务 X 标为完成");

    const system = lastSystemPrompt();
    expect(system).not.toContain("任务意图提醒");
  });

  it("user_message 始终保持原始文本（不污染对话历史）", async () => {
    render(<AIAssistantPanelContent />, { wrapper: wrap() });
    const originalText = "帮我创建任务：明天跑步";
    await sendViaUI(originalText);

    const userMessage = lastUserMessage();
    // v2.26.3 / T-3096-5：user_message 必须是原始文本，没有附加任何强提示
    expect(userMessage).toBe(originalText);
    expect(userMessage).not.toContain("任务意图提醒");
  });
});
