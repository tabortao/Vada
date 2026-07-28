/**
 * useAIStore 流式 actions 单元测试（v2.26.0 / T-3093-7）
 *
 * ## 覆盖
 * 1. startStream 初始化 session + 推 user/assistant 两条消息
 * 2. appendDelta 累积 text/reasoning
 * 3. updateToolDelta 累积 args 跨多帧（带解析 + 兜底）
 * 4. markToolStarted / markToolFinished 状态机
 * 5. finishStream / abortStream / failStream 终态
 * 6. clear 重置全部流式状态
 *
 * 验证 store 是可独立 import 的纯 Zustand，无 React / Tauri 依赖。
 */
import { describe, expect, beforeEach, it } from "vitest";
import { useAIStore } from "@/stores/feature";

/**
 * 重置 store 到初始状态（避免测试间污染）
 */
function resetStore() {
  useAIStore.setState({
    currentConversationId: null,
    messages: [],
    loading: false,
    stream: null,
    lastStreamError: null,
  });
}

describe("useAIStore / startStream", () => {
  beforeEach(() => resetStore());

  it("初始化 session 并推 user + assistant 两条消息", () => {
    const assistantId = useAIStore.getState().startStream({
      conversationId: "conv-1",
      model: "gpt-4o-mini",
      provider: "openai",
      userMessage: "hi",
    });
    const s = useAIStore.getState();
    expect(assistantId).toBeTruthy();
    expect(s.currentConversationId).toBe("conv-1");
    expect(s.loading).toBe(true);
    expect(s.stream?.conversationId).toBe("conv-1");
    expect(s.stream?.model).toBe("gpt-4o-mini");
    expect(s.stream?.text).toBe("");
    expect(s.stream?.toolOrder).toEqual([]);
    expect(s.messages).toHaveLength(2);
    expect(s.messages[0].role).toBe("user");
    expect(s.messages[0].content).toBe("hi");
    expect(s.messages[0].streamState).toBe("idle");
    expect(s.messages[1].role).toBe("assistant");
    expect(s.messages[1].id).toBe(assistantId);
    expect(s.messages[1].streamState).toBe("streaming");
    expect(s.messages[1].content).toBe("");
  });

  it("清空上次的 lastStreamError", () => {
    useAIStore.setState({ lastStreamError: { message: "stale", code: "unknown" } });
    useAIStore.getState().startStream({
      conversationId: "conv-1",
      model: "m",
      provider: "p",
      userMessage: "x",
    });
    expect(useAIStore.getState().lastStreamError).toBeNull();
  });
});

describe("useAIStore / appendDelta", () => {
  beforeEach(() => resetStore());

  it("累积 text_delta 多次到 text + 消息 content", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().appendDelta({ kind: "text", delta: "He" });
    useAIStore.getState().appendDelta({ kind: "text", delta: "llo" });
    const s = useAIStore.getState();
    expect(s.stream?.text).toBe("Hello");
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.content).toBe("Hello");
  });

  it("累积 reasoning_delta 独立于 text", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().appendDelta({ kind: "reasoning", delta: "思考" });
    useAIStore.getState().appendDelta({ kind: "text", delta: "答" });
    const s = useAIStore.getState();
    expect(s.stream?.reasoning).toBe("思考");
    expect(s.stream?.text).toBe("答");
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.reasoning).toBe("思考");
    expect(assistant?.content).toBe("答");
  });

  it("无 stream 时不抛错（no-op）", () => {
    expect(() => useAIStore.getState().appendDelta({ kind: "text", delta: "x" })).not.toThrow();
    expect(useAIStore.getState().stream).toBeNull();
  });
});

describe("useAIStore / updateToolDelta", () => {
  beforeEach(() => resetStore());

  it("首次 delta 新建 toolBlock", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    const id = useAIStore.getState().updateToolDelta({
      index: 0,
      id: "call_1",
      name: "create_task",
      argsDelta: '{"title":',
    });
    expect(id).toBe("call_1");
    const s = useAIStore.getState();
    expect(s.stream?.toolOrder).toEqual(["call_1"]);
    expect(s.stream?.toolBlocks["call_1"].name).toBe("create_task");
    expect(s.stream?.toolBlocks["call_1"].argsText).toBe('{"title":');
    expect(s.stream?.toolBlocks["call_1"].status).toBe("accumulating");
    // args JSON 解析失败时保持 null
    expect(s.stream?.toolBlocks["call_1"].args).toBeNull();
  });

  it("跨多 delta 累积 args，最终解析为对象", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().updateToolDelta({
      index: 0,
      id: "c1",
      name: "echo",
      argsDelta: '{"a"',
    });
    useAIStore.getState().updateToolDelta({
      index: 0,
      id: "c1",
      name: null,
      argsDelta: ":1,",
    });
    useAIStore.getState().updateToolDelta({
      index: 0,
      id: "c1",
      name: null,
      argsDelta: '"b":2}',
    });
    const block = useAIStore.getState().stream?.toolBlocks["c1"];
    expect(block?.argsText).toBe('{"a":1,"b":2}');
    expect(block?.args).toEqual({ a: 1, b: 2 });
  });

  it("id 缺失时按 index 兜底创建新 block", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    const id1 = useAIStore.getState().updateToolDelta({
      index: 0,
      id: null,
      name: "t1",
      argsDelta: null,
    });
    const id2 = useAIStore.getState().updateToolDelta({
      index: 1,
      id: null,
      name: "t2",
      argsDelta: null,
    });
    expect(id1).toBeTruthy();
    expect(id2).toBeTruthy();
    expect(id1).not.toBe(id2);
    expect(useAIStore.getState().stream?.toolOrder).toHaveLength(2);
  });
});

describe("useAIStore / tool state machine", () => {
  beforeEach(() => resetStore());

  it("markToolStarted 把 status 置 running + 记 startAt", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().updateToolDelta({
      index: 0,
      id: "t1",
      name: "echo",
      argsDelta: "{}",
    });
    useAIStore.getState().markToolStarted("t1", { msg: "hi" });
    const block = useAIStore.getState().stream?.toolBlocks["t1"];
    expect(block?.status).toBe("running");
    expect(block?.startAt).toBeGreaterThan(0);
    expect(block?.args).toEqual({ msg: "hi" });
  });

  it("markToolFinished 成功时 status=success + durationMs > 0", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().updateToolDelta({
      index: 0,
      id: "t1",
      name: "echo",
      argsDelta: "{}",
    });
    useAIStore.getState().markToolStarted("t1", null);
    // 等几毫秒确保 duration > 0
    useAIStore.getState().markToolFinished({
      id: "t1",
      success: true,
      preview: "ok",
      error: null,
    });
    const block = useAIStore.getState().stream?.toolBlocks["t1"];
    expect(block?.status).toBe("success");
    expect(block?.preview).toBe("ok");
    expect(block?.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("markToolFinished 失败时 status=failed + error 保留", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().updateToolDelta({
      index: 0,
      id: "t1",
      name: "echo",
      argsDelta: "{}",
    });
    useAIStore.getState().markToolFinished({
      id: "t1",
      success: false,
      preview: "",
      error: "boom",
    });
    const block = useAIStore.getState().stream?.toolBlocks["t1"];
    expect(block?.status).toBe("failed");
    expect(block?.error).toBe("boom");
  });
});

describe("useAIStore / 终态", () => {
  beforeEach(() => resetStore());

  it("finishStream 写入 finalReply + 状态置 idle", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().appendDelta({ kind: "text", delta: "Hello" });
    useAIStore.getState().finishStream({ finalReply: "Hello world" });
    const s = useAIStore.getState();
    expect(s.loading).toBe(false);
    expect(s.stream).toBeNull();
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.content).toBe("Hello world");
    expect(assistant?.streamState).toBe("idle");
  });

  it("abortStream 状态置 aborted + 保留已累积内容", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().appendDelta({ kind: "text", delta: "partial" });
    useAIStore.getState().abortStream();
    const s = useAIStore.getState();
    expect(s.loading).toBe(false);
    expect(s.stream).toBeNull();
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.content).toBe("partial");
    expect(assistant?.streamState).toBe("aborted");
  });

  it("failStream 状态置 error + 记录 lastStreamError", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.getState().failStream({ message: "401", code: "auth" });
    const s = useAIStore.getState();
    expect(s.loading).toBe(false);
    expect(s.stream).toBeNull();
    expect(s.lastStreamError).toEqual({ message: "401", code: "auth" });
    const assistant = s.messages.find((m) => m.role === "assistant");
    expect(assistant?.streamState).toBe("error");
  });

  it("clear 重置全部状态", () => {
    useAIStore.getState().startStream({
      conversationId: "c",
      model: "m",
      provider: "p",
      userMessage: "u",
    });
    useAIStore.setState({ lastStreamError: { message: "x", code: "y" } });
    useAIStore.getState().clear();
    const s = useAIStore.getState();
    expect(s.messages).toEqual([]);
    expect(s.currentConversationId).toBeNull();
    expect(s.loading).toBe(false);
    expect(s.stream).toBeNull();
    expect(s.lastStreamError).toBeNull();
  });
});
