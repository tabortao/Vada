/**
 * useChatStream hook 单元测试（v2.26.0 / T-3093-8）
 *
 * ## 覆盖
 * 1. 纯文本流式（4 个 text_delta + done）— 验证 store 累积
 * 2. 工具调用流式（tool_call_delta → tool_started → tool_finished → done）— 验证工具块状态机
 * 3. 用户中途取消（cancel → aborted）— 验证 cancel 调 ai_chat_cancel
 * 4. 错误流（error event）— 验证 failStream + lastStreamError
 *
 * ## Mock 策略
 * - `vi.mock("@/lib/tauri")` 拦截 invoke
 * - 模拟 invoke 调用方传入的 Channel，**手动 dispatch 事件**到 Channel.onmessage
 * - 拿到 mock channel 引用后用 `(channel as any)._handlers` 触发 onmessage
 */
import { describe, expect, beforeEach, it, vi, type Mock } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAIStore } from "@/stores/feature";
import { useChatStream } from "@/hooks/useChatStream";

// ============== Mock tauri ==============

// 收集 invoke 调用 + 提供 mock Channel 类
const invokeCalls: Array<{ cmd: string; args: unknown }> = [];
let mockChannelHandler: ((evt: unknown) => void) | null = null;

vi.mock("@/lib/tauri", () => ({
  call: vi.fn(async (cmd: string, args: unknown) => {
    invokeCalls.push({ cmd, args });
    // ai_chat_stream：拿到 channel 后挂 handler 引用
    if (cmd === "ai_chat_stream" && args && typeof args === "object") {
      const a = args as { onEvent?: { onmessage?: (evt: unknown) => void } };
      if (a.onEvent?.onmessage) {
        mockChannelHandler = a.onEvent.onmessage;
      }
    }
    // 模拟 invoke resolve = Done event 已收
    if (cmd === "ai_chat_stream") {
      return {
        reply: "mock reply",
        model: "test-model",
        provider: "test",
        tool_calls: [],
        rounds: 1,
        injected_memory_count: 0,
        injected_skill_name: null,
        conversation_id: "conv-1",
        conversation_created: false,
      };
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

/**
 * 模拟 Channel 收到一个事件（驱动 hook 的 onmessage 回调）
 */
function emitEvent(evt: unknown) {
  if (mockChannelHandler) {
    mockChannelHandler(evt);
  } else {
    throw new Error("Channel handler 尚未注册；请先调 send()");
  }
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

// ============== 测试 ==============

describe("useChatStream / 纯文本流式", () => {
  it("4 个 text_delta + done：store 累积 + 状态正确", async () => {
    const { result } = renderHook(() => useChatStream());
    const sendPromise = act(async () => {
      const p = result.current.send({
        conversation_id: "conv-1",
        user_message: "hi",
      });
      // 同步让 mock channel 注册
      await Promise.resolve();
      // 模拟后端事件序列
      emitEvent({
        type: "started",
        conversationId: "conv-1",
        model: "gpt-4o-mini",
        provider: "openai",
      });
      emitEvent({ type: "text_delta", delta: "Hel" });
      emitEvent({ type: "text_delta", delta: "lo" });
      emitEvent({ type: "text_delta", delta: ", " });
      emitEvent({ type: "text_delta", delta: "world!" });
      emitEvent({
        type: "done",
        output: {
          reply: "Hello, world!",
          model: "gpt-4o-mini",
          provider: "openai",
          tool_calls: [],
          rounds: 1,
          injected_memory_count: 0,
          injected_skill_name: null,
          conversation_id: "conv-1",
          conversation_created: false,
        },
      });
      return p;
    });

    await sendPromise;
    const s = useAIStore.getState();
    expect(s.loading).toBe(false);
    expect(s.stream).toBeNull();
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.content).toBe("Hello, world!");
    expect(assistant?.streamState).toBe("idle");
    // invoke 被调一次
    expect(invokeCalls.some((c) => c.cmd === "ai_chat_stream")).toBe(true);
  });
});

describe("useChatStream / 工具调用流式", () => {
  it("tool_call_delta → tool_started → tool_finished → done：工具块状态机正确", async () => {
    const { result } = renderHook(() => useChatStream());
    await act(async () => {
      const p = result.current.send({
        conversation_id: "conv-1",
        user_message: "echo",
      });
      await Promise.resolve();
      emitEvent({
        type: "started",
        conversationId: "conv-1",
        model: "m",
        provider: "p",
      });
      // 工具参数跨 3 帧累积
      emitEvent({
        type: "tool_call_delta",
        index: 0,
        id: "call_1",
        name: "echo",
        argsDelta: '{"a"',
      });
      emitEvent({
        type: "tool_call_delta",
        index: 0,
        id: "call_1",
        name: null,
        argsDelta: ":1}",
      });
      // 工具开始
      emitEvent({
        type: "tool_started",
        id: "call_1",
        name: "echo",
        args: { a: 1 },
      });
      // 工具完成
      emitEvent({
        type: "tool_finished",
        id: "call_1",
        name: "echo",
        success: true,
        preview: '{"a":1}',
        error: null,
      });
      // 后续文本 + done
      emitEvent({ type: "text_delta", delta: "Done" });
      emitEvent({
        type: "done",
        output: {
          reply: "Done",
          model: "m",
          provider: "p",
          tool_calls: [],
          rounds: 2,
          injected_memory_count: 0,
          injected_skill_name: null,
          conversation_id: "conv-1",
          conversation_created: false,
        },
      });
      await p;
    });

    const s = useAIStore.getState();
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.content).toBe("Done");
    const block = assistant?.toolBlocks?.["call_1"];
    expect(block?.status).toBe("success");
    expect(block?.args).toEqual({ a: 1 });
    expect(block?.preview).toBe('{"a":1}');
  });
});

describe("useChatStream / 取消", () => {
  it("cancel() 调 ai_chat_cancel", async () => {
    const { result } = renderHook(() => useChatStream());
    await act(async () => {
      const p = result.current.send({
        conversation_id: "conv-cancel",
        user_message: "hi",
      });
      await Promise.resolve();
      emitEvent({
        type: "started",
        conversationId: "conv-cancel",
        model: "m",
        provider: "p",
      });
      // 用户点取消
      result.current.cancel();
      // 模拟后端响应 Aborted
      emitEvent({ type: "aborted" });
      await p;
    });

    // 验证 ai_chat_cancel 被调
    const cancelCall = invokeCalls.find((c) => c.cmd === "ai_chat_cancel");
    expect(cancelCall).toBeTruthy();
    expect((cancelCall!.args as { conversationId: string }).conversationId).toBe("conv-cancel");

    // store 状态：aborted
    const assistant = useAIStore.getState().messages.find((m) => m.role === "assistant");
    expect(assistant?.streamState).toBe("aborted");
  });

  it("未发起流式时 cancel 是 no-op", () => {
    const { result } = renderHook(() => useChatStream());
    act(() => {
      result.current.cancel();
    });
    // 不抛错，不调 invoke
    const cancelCalls = invokeCalls.filter((c) => c.cmd === "ai_chat_cancel");
    expect(cancelCalls).toHaveLength(0);
  });
});

describe("useChatStream / 错误流", () => {
  it("error 事件 → failStream + lastStreamError", async () => {
    const { result } = renderHook(() => useChatStream());
    let caught: Error | null = null;
    await act(async () => {
      const p = result.current.send({
        conversation_id: "conv-err",
        user_message: "hi",
      });
      await Promise.resolve();
      emitEvent({
        type: "started",
        conversationId: "conv-err",
        model: "m",
        provider: "p",
      });
      // 后端发错误事件
      emitEvent({ type: "error", message: "401 Unauthorized", code: "auth" });
      try {
        await p;
      } catch (e) {
        caught = e as Error;
      }
    });

    expect(caught).not.toBeNull();
    expect((caught as unknown as Error).message).toContain("401");
    const s = useAIStore.getState();
    expect(s.lastStreamError).toEqual({ message: "401 Unauthorized", code: "auth" });
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.streamState).toBe("error");
  });

  it("invoke 抛错（非 channel error）→ failStream + setError", async () => {
    // 临时覆盖 mock：让 ai_chat_stream 抛错
    const tauri = await import("@/lib/tauri");
    (tauri.call as Mock).mockImplementationOnce(async () => {
      throw new Error("network down");
    });

    const { result } = renderHook(() => useChatStream());
    let caught: Error | null = null;
    await act(async () => {
      try {
        await result.current.send({
          conversation_id: "conv-net",
          user_message: "hi",
        });
      } catch (e) {
        caught = e as Error;
      }
    });
    expect((caught as unknown as Error).message).toBe("network down");
    const s = useAIStore.getState();
    expect(s.lastStreamError?.message).toBe("network down");
    expect(s.loading).toBe(false);
  });
});
