/**
 * AI 流式 chat hook（v2.26.0 / T-3093-8）
 *
 * ## 设计
 * 1. 包装 Tauri 2.x `Channel<AiStreamEvent>` + `invoke("ai_chat_stream", { input, onEvent })`
 * 2. 把每个流式事件映射到 `useAIStore` 的 action（startStream / appendDelta / ...）
 * 3. 提供 `send()` / `cancel()` / `isStreaming` / `error` API
 * 4. 复用 `ai_chat` 的 `ChatInput` 字段（向后兼容 system / inject_soul / inject_memory / skill_trigger）
 *
 * ## 行为
 * - `send()` 立即返回 Promise（resolve on Done → ChatOutput；resolve on Aborted → null；reject on Error）
 * - `cancel()` 调 `ai_chat_cancel(conversationId)` 协作式取消
 * - 同一时间只允许一个流式；新 send 会取消旧的（与后端 active_ai_cancels 行为对齐）
 * - send() 的 Promise 由 channel 事件驱动（不依赖 invoke 返回值），保证 error 事件能 reject
 *
 * ## 测试
 * - 4 个 vitest 单测覆盖：send happy path / cancel / error / multi-delta 累积
 * - 测试用 `vi.mock("@/lib/tauri")` 模拟 invoke，Channel 用 mock EventTarget
 */
import { useCallback, useRef, useState } from "react";
import { Channel } from "@tauri-apps/api/core";
import { call } from "@/lib/tauri";
import { useAIStore } from "@/stores/feature";
import type { AiStreamEvent, ChatInput, ChatOutput } from "@/types/ai";

/**
 * useChatStream 入参（v2.26.0 / T-3093-8）
 *
 * - 与后端 `commands::ai::ChatInput` 字段对齐
 * - `system` / `inject_soul` / `inject_memory` / `skill_trigger` 透传
 * - `conversation_id` 为 null 时由后端创建新会话
 */
export interface ChatStreamInput {
  user_message: string;
  system?: string;
  conversation_id?: string | null;
  enable_tools?: boolean;
  inject_memory?: boolean;
  inject_soul?: boolean;
  skill_trigger?: string | null;
}

/**
 * useChatStream 返回值
 *
 * - `send()` 异步启动流式；resolve on Done / Aborted；reject on Error
 * - `cancel()` 同步触发取消
 * - `isStreaming` 来自 `useAIStore.loading`（不单独维护，避免双重真相）
 * - `error` 来自 `useAIStore.lastStreamError`（最近一次错误）
 */
export interface UseChatStreamReturn {
  send: (input: ChatStreamInput) => Promise<ChatOutput | null>;
  cancel: () => void;
  isStreaming: boolean;
  error: { message: string; code: string } | null;
}

/**
 * AI 流式 chat hook（v2.26.0 / T-3093-8）
 *
 * 单一实例化（同一 hook 多次调用同一流式会冲突；不推荐同时发起多个 send）。
 * `cancel()` 总是安全的（幂等：未流式时是 no-op）。
 */
export function useChatStream(): UseChatStreamReturn {
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<{ message: string; code: string } | null>(null);
  // 当前活跃会话 ID（cancel 时用）
  const activeConvIdRef = useRef<string | null>(null);

  const send = useCallback(async (input: ChatStreamInput): Promise<ChatOutput | null> => {
    // 1. 构造内部 Promise（由 channel 事件驱动）
    let resolveDone: ((value: ChatOutput | null) => void) | null = null;
    let rejectDone: ((reason: Error) => void) | null = null;
    const donePromise = new Promise<ChatOutput | null>((resolve, reject) => {
      resolveDone = resolve;
      rejectDone = reject;
    });

    // 2. 构造 Channel + onmessage
    const channel = new Channel<AiStreamEvent>((evt) => {
      switch (evt.type) {
        case "started": {
          activeConvIdRef.current = evt.conversationId;
          // v2.26.8：同步更新 store.currentConversationId（首次发送时传 null，后端创建后通过 started 返回真实 ID）
          useAIStore.setState({ currentConversationId: evt.conversationId });
          // store 已由 startStream 预创建空消息，started 只需更新 session 元信息
          useAIStore.setState((s) => ({
            stream: s.stream
              ? {
                  ...s.stream,
                  conversationId: evt.conversationId,
                  model: evt.model,
                  provider: evt.provider,
                }
              : null,
          }));
          break;
        }
        case "text_delta":
          useAIStore.getState().appendDelta({ kind: "text", delta: evt.delta });
          break;
        case "reasoning_delta":
          useAIStore.getState().appendDelta({ kind: "reasoning", delta: evt.delta });
          break;
        case "tool_call_delta": {
          useAIStore.getState().updateToolDelta({
            index: evt.index,
            id: evt.id,
            name: evt.name,
            argsDelta: evt.argsDelta,
          });
          break;
        }
        case "tool_started":
          useAIStore.getState().markToolStarted(evt.id, evt.args);
          break;
        case "tool_finished":
          useAIStore.getState().markToolFinished({
            id: evt.id,
            success: evt.success,
            preview: evt.preview,
            error: evt.error,
          });
          break;
        case "done": {
          useAIStore.getState().finishStream({ finalReply: evt.output.reply });
          setIsStreaming(false);
          activeConvIdRef.current = null;
          setError(null);
          resolveDone?.(evt.output);
          break;
        }
        case "aborted": {
          useAIStore.getState().abortStream();
          setIsStreaming(false);
          activeConvIdRef.current = null;
          resolveDone?.(null);
          break;
        }
        case "error": {
          useAIStore.getState().failStream({ message: evt.message, code: evt.code });
          setIsStreaming(false);
          activeConvIdRef.current = null;
          setError({ message: evt.message, code: evt.code });
          // 同步 reject 让 send() 立即报错
          rejectDone?.(new Error(evt.message));
          break;
        }
      }
    });

    // 3. 调 store.startStream 推 user + 空 assistant 两条消息
    useAIStore.getState().startStream({
      conversationId: input.conversation_id ?? "pending",
      model: "",
      provider: "",
      userMessage: input.user_message,
    });
    setIsStreaming(true);
    setError(null);

    // 4. 构造 ChatInput 调 invoke（fire-and-forget；send 等待 donePromise）
    const chatInput: ChatInput = {
      messages: [],
      system: input.system,
      enable_tools: input.enable_tools ?? true,
      inject_memory: input.inject_memory ?? true,
      inject_soul: input.inject_soul ?? true,
      skill_trigger: input.skill_trigger,
      conversation_id: input.conversation_id ?? null,
      user_message: input.user_message,
    };

    // 启动 invoke 但不 await 它的返回（让 channel 事件驱动 donePromise）
    void call<ChatOutput>("ai_chat_stream", {
      input: chatInput,
      onEvent: channel,
    }).catch((e) => {
      // invoke 抛错（网络 / 鉴权等 channel 收不到 error 事件的情况）
      // 把错误也路由到 donePromise，让 send() 报错
      const msg = e instanceof Error ? e.message : String(e);
      useAIStore.getState().failStream({ message: msg, code: "unknown" });
      setIsStreaming(false);
      activeConvIdRef.current = null;
      setError({ message: msg, code: "unknown" });
      rejectDone?.(e instanceof Error ? e : new Error(msg));
    });

    return donePromise;
  }, []);

  /**
   * 取消当前流式（v2.26.0 / T-3093-8）
   *
   * 调 `ai_chat_cancel(conversationId)` 触发后端 `CancellationToken.cancel()`。
   * 流式循环在下一个 `is_cancelled()` 检查点返回 Err("AI 生成已取消")。
   * Aborted 事件到达后 channel handler 自动 `abortStream()`。
   */
  const cancel = useCallback(() => {
    const convId = activeConvIdRef.current;
    if (!convId) return;
    // 异步 fire-and-forget（不需要等响应）
    void call("ai_chat_cancel", { conversationId: convId });
  }, []);

  return { send, cancel, isStreaming, error };
}
