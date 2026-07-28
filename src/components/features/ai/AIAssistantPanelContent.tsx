/**
 * AI 助理面板（v2.11.1 T-3008 紧凑布局重构）
 *
 * **v2.11.0 布局**（已废弃）：左侧 224px AIConversationSidebar 整列 + 右侧聊天主区
 * **v2.11.1 布局**（当前）：顶栏 36px 集成「▼ 当前会话标题」Popover 触发器 + 「+ 新对话」 + 「清屏」
 *                       主区占满整个宽度，节省 188px 给聊天主区
 *
 * **数据流**：
 * - 当前会话 ID → useAIStore.currentConversationId
 * - 切换会话 → useConversationMessages 自动加载 → setMessages 同步
 * - 发送消息 → useChatStream.send() → 调后端 ai_chat_stream → channel 事件逐帧更新 store
 *
 * **v2.26.0 / T-3093-8 改造**：
 * - 旧 `call<ChatOutput>("ai_chat", ...)` 同步等响应 → 改为 `useChatStream.send()` 启动流式
 * - store 改用 `useAIStore.startStream/appendDelta/...` 流式 actions（loading 内部派生）
 * - `send()` 内部已自动推 user + 空 assistant 两条消息；前端不重复 append
 *
 * **v2.26.0 / T-3093-9 UI 改造**：
 * - 发送按钮 → 流式时变为「停止」按钮（红色 Square 图标）
 * - 消息气泡：流式时用 `<Markdown streaming>` 降级；工具块以紧凑卡片内嵌；reasoning 折叠面板
 * - 流式期间禁用会话切换、Textarea
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Bot,
  Send,
  Square,
  Trash2,
  User,
  Sparkles,
  Settings as SettingsIcon,
  Plus,
  ChevronDown,
  ChevronRight,
  MessageCirclePlus,
  Copy,
  Check,
  ListTodo,
  FileText,
  Lightbulb,
  Wrench,
  Brain,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAIStore, type AIMessageUI } from "@/stores/feature";
import { useUIStore } from "@/stores/ui";
import { useSettings } from "@/hooks/useSettings";
import { useTasks } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useQueryClient } from "@tanstack/react-query";
import { buildAiContext } from "@/lib/ai_context";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";
import { AIConversationList } from "./AIConversationList";
import { Markdown } from "./Markdown";
import { SkillCommandPalette } from "./SkillCommandPalette";
import {
  useConversations,
  useCreateConversation,
  useConversationMessages,
} from "@/hooks/useAiConversations";
import { useChatStream } from "@/hooks/useChatStream";
import type { StreamToolBlock } from "@/types/ai";

/**
 * v2.26.0 / T-3093-7：UI 消息类型别名（继承自 useAIStore）
 *
 * - 等价 `AIMessageUI`（{ id, role, content, streamState, toolBlocks, toolOrder, reasoning }）
 * - 历史会话加载（`useConversationMessages` 返回的 `AiMessage[]`）需要补 `id` + `streamState: "idle"`
 */
type ChatMessage = AIMessageUI;

/**
 * 构造本地唯一 ID（v2.26.0 / T-3093-7）
 *
 * 与 `feature.ts::localId` 逻辑一致。`crypto.randomUUID()` 优先，回退 timestamp+random。
 */
function localId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function AIAssistantPanelContent() {
  const { data: settings } = useSettings();
  // v2.26.0 / T-3093-8：从 store 解构流式状态（loading → 仍存在，store 内部由 startStream/finishStream 控制）
  const { messages, loading, clear, currentConversationId, setCurrentConversationId, setMessages } = useAIStore();
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  // v2.11.6 T-3013：监听 AI 助理面板开关，让新对话 Dialog 居中时避开 320px 右侧面板
  const aiPanelOpen = useUIStore((s) => s.aiPanelOpen);
  const [input, setInput] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  /** v2.11.2 T-3009：新建对话 Dialog 状态 */
  const [newConvOpen, setNewConvOpen] = useState(false);
  const [newConvTitle, setNewConvTitle] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  /** v2.11.4 T-3011：输入框 ref（用于自动变高） */
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const createMut = useCreateConversation();
  const { data: conversations = [] } = useConversations(false);
  // v2.26.0 / T-3093-8：流式 hook（send + cancel + isStreaming）
  const qc = useQueryClient();
  const { send, cancel, isStreaming } = useChatStream();

  /**
   * v2.11.2 T-3009：点击历史会话时加载该会话的所有消息
   * 监听 currentConversationId 变化 → 从后端拉取 → 同步到 store
   */
  const { data: currentMessages } = useConversationMessages(currentConversationId);
  useEffect(() => {
    if (!currentConversationId) {
      setMessages([]);
      return;
    }
    if (!currentMessages) return;
    const msgs: ChatMessage[] = currentMessages
      .filter((m) => m.role === "user" || m.role === "assistant" || m.role === "system")
      .map((m) => ({
        id: localId(),
        role: m.role as ChatMessage["role"],
        content: m.content,
        streamState: "idle" as const,
      }));
    setMessages(msgs);
  }, [currentConversationId, currentMessages, setMessages]);

  const hasActiveProvider = !!settings?.active_ai;
  const privacyMode = !!settings?.ai_privacy_mode;

  // 当前会话的标题
  const currentTitle = currentConversationId
    ? conversations.find((c) => c.id === currentConversationId)?.title ?? "新对话"
    : "新对话";

  // 自动滚到底部
  // v2.26.0 / T-3093-9：监听 isStreaming 触发自动滚动（每 chunk 一次）
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isStreaming]);

  /**
   * T-3022 / v2.11.11：AI 助理面板展开时自动聚焦输入框
   * - 行为：mount 时调 `inputRef.current?.focus()`，光标停在末尾
   * - 触发点：用户首次打开 / 关闭后重新打开 AI 助理侧栏
   *   （AIAssistantPanel 在 `aiPanelOpen=false` 时返回 null → content unmount，
   *    重新打开时 remount → useEffect 触发）
   * - 用 setTimeout 0 让 Radix Popover / ScrollArea 等初始化完成后再 focus
   *   （与 TaskInputBar T-3019 / GlobalSearch L92 行为对齐）
   */
  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  /**
   * v2.11.4 T-3011：输入框自动变高
   * - 最小 40px（单行），最大 200px（超过则滚动条）
   * - v2.11.5 T-3012：input 为空时强制设 40px（解决浏览器默认 scrollHeight
   *   在 rows={1} + padding 下略大于 40px 的问题）
   * - 用 useLayoutEffect 在 DOM 更新后立即计算 scrollHeight（避免闪烁）
   */
  const MIN_INPUT_HEIGHT = 40;
  const MAX_INPUT_HEIGHT = 200;
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (input === "") {
      // 空态：强制 40px（不受浏览器 scrollHeight 计算影响）
      el.style.height = `${MIN_INPUT_HEIGHT}px`;
      el.style.overflowY = "hidden";
      return;
    }
    el.style.height = "auto";
    const next = Math.min(Math.max(el.scrollHeight, MIN_INPUT_HEIGHT), MAX_INPUT_HEIGHT);
    el.style.height = `${next}px`;
    el.style.overflowY = next >= MAX_INPUT_HEIGHT ? "auto" : "hidden";
  }, [input]);

  async function handleSend() {
    const text = input.trim();
    if (!text || isStreaming) return;

    // 隐私模式 / 缺 provider 走本地错误路径（不调后端）
    if (privacyMode) {
      useAIStore.setState((s) => ({
        messages: [
          ...s.messages,
          { id: localId(), role: "user", content: text, streamState: "idle" as const },
          {
            id: localId(),
            role: "assistant",
            content: "当前处于 AI 隐私模式（仅本地规则）。请到「设置 → AI 配置」中关闭隐私模式后重试。",
            streamState: "idle" as const,
          },
        ],
      }));
      setInput("");
      return;
    }

    if (!hasActiveProvider) {
      useAIStore.setState((s) => ({
        messages: [
          ...s.messages,
          { id: localId(), role: "user", content: text, streamState: "idle" as const },
          {
            id: localId(),
            role: "assistant",
            content: "尚未配置激活的 AI 供应商。请到「设置 → AI 配置」中新增供应商并设为激活。",
            streamState: "idle" as const,
          },
        ],
      }));
      setInput("");
      return;
    }

    // v2.11.0 T-3005：没有当前会话 → 新建一个
    let convId = currentConversationId;
    if (!convId) {
      const newConv = await createMut.mutateAsync({});
      convId = newConv.id;
      setCurrentConversationId(convId);
    }

    // v2.26.0 / T-3093-8：构造 system prompt + 调 useChatStream.send()
    // - send() 内部自动调 store.startStream() 推 user + 空 assistant 两条消息
    // - send() 内部建 Channel + invoke("ai_chat_stream") + onmessage 派发到 store actions
    // - 前端**不**再调 appendMessage
    // - isStreaming 自动从 store.loading 派生（避免双重真相）
    const context = buildAiContext({ projects, tasks });
    const systemPrompt =
      `你是 Vada AI 助理，拥有当前用户的真实项目与任务数据。\n` +
      `当用户问及具体任务 / 项目时，优先基于以下数据回答（找不到的字段标"未知"）。\n\n` +
      context;
    setInput("");
    try {
      await send({
        system: systemPrompt,
        conversation_id: convId,
        user_message: text,
      });
      // v2.26.0 / T-3093-9：done 后让会话消息列表重新拉取（拿到持久化的 assistant + tool 消息）
      qc.invalidateQueries({ queryKey: ["ai-conversation-messages", convId] });
      qc.invalidateQueries({ queryKey: ["ai-conversation-list"] });
    } catch {
      // send() 失败已在 store.lastStreamError 记录 + assistant 消息 streamState=error
      // 这里静默即可（不抛给用户额外错误，UI 已显示）
    }
  }

  function handleNewConversation() {
    // v2.11.2 T-3009：改为打开 Dialog 弹窗让用户输入标题
    setNewConvTitle("");
    setNewConvOpen(true);
  }

  /** v2.11.2 T-3009：创建带标题的新对话 */
  async function handleCreateWithTitle() {
    const title = newConvTitle.trim();
    if (!title) return;
    const conv = await createMut.mutateAsync({ title });
    setCurrentConversationId(conv.id);
    setMessages([]);
    setNewConvOpen(false);
    setNewConvTitle("");
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  /**
   * v2.11.5 T-3012：从技能面板选中一个 trigger
   * - 替换 input 中最后一个 `/xxx` 段为完整的 trigger + 一个空格
   * - 例如：input = "帮我 /wee" + 选中 /weekly → input = "帮我 /weekly "
   *
   * v2.11.5 T-3012-fix：选中后光标必须定位到 trigger + 空格**之后**，
   *   方便用户直接继续输入。React 受控 input 的 setInput 是异步的，
   *   需用 requestAnimationFrame 等待 DOM 同步后再 setSelectionRange。
   */
  function handleSelectSkill(trigger: string) {
    const lastSlash = input.lastIndexOf("/");
    if (lastSlash < 0) return;
    const before = input.slice(0, lastSlash);
    const newValue = before + trigger + " ";
    const cursorPos = newValue.length; // 末尾（trigger + 空格之后）
    setInput(newValue);
    // 等 React 把新 value 同步到 DOM，再 focus + 设置光标位置
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      try {
        el.setSelectionRange(cursorPos, cursorPos);
      } catch {
        // 部分浏览器在 textarea 受控情况下可能抛错，忽略
      }
    });
  }

  /**
   * v2.11.4 T-3011：发送后重置输入框高度为 40px
   * （useLayoutEffect 也会响应 input 变化，但发送时 setInput("") 后 useLayoutEffect
   *  会重新计算 empty state 的 scrollHeight，所以这里不需要手动处理）
   */

  // 关闭 Popover 后回调：切换/新建后自动关闭
  function closeHistoryPopover() {
    setHistoryOpen(false);
  }

  return (
    <div className="flex h-full flex-col">
      {/* 顶部条 v2.11.1：紧凑布局（36px 高度） */}
      <div className="flex flex-shrink-0 items-center justify-between gap-1.5 border-b border-border px-2 py-1.5">
        {/* 左侧：▼ 当前会话标题（Popover 触发器） + + 新对话 */}
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <Popover open={historyOpen} onOpenChange={setHistoryOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-7 max-w-[260px] gap-1 px-2 text-[11px]"
                data-testid="ai-conv-trigger"
                title="切换对话历史"
              >
                <Sparkles className="h-3 w-3 flex-shrink-0 text-accent" />
                <span className="truncate">{currentTitle}</span>
                <ChevronDown className="h-3 w-3 flex-shrink-0 opacity-60" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              sideOffset={6}
              className="w-auto p-0"
              data-testid="ai-conv-popover"
            >
              <AIConversationList
                onSelect={closeHistoryPopover}
                onNew={closeHistoryPopover}
              />
            </PopoverContent>
          </Popover>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 flex-shrink-0"
            onClick={handleNewConversation}
            disabled={createMut.isPending || isStreaming}
            title={isStreaming ? "流式生成中，结束后再新建" : "新建对话"}
            data-testid="ai-new-conv"
          >
            <MessageCirclePlus className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* 右侧：清屏（仅在有消息时显示） */}
        <div className="flex flex-shrink-0 items-center gap-1">
          {messages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={clear}
              title="清空当前会话显示（不删除会话）"
              data-testid="ai-clear"
            >
              <Trash2 className="mr-1 h-3 w-3" />
              清屏
            </Button>
          )}
        </div>
      </div>

      {/* 聊天主区（占满整个宽度） */}
      <div className="flex h-full flex-1 flex-col overflow-hidden">
        {/* 消息列表 */}
        <ScrollArea className="flex-1">
          <div ref={scrollRef} className="space-y-3 p-3">
            {messages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center px-6 py-8">
                <Bot className="mb-3 h-10 w-10 text-primary/50" />
                <p className="text-sm font-medium text-foreground">你好，我是 Vada AI 助理</p>
                {/* v2.11.6 T-3013：3 个常用问题快捷按钮
                 * - 点击后内容进入输入框（用户可继续完善或直接回车发送）
                 * - 比纯文本提示更实用，符合主流 AI 助理 UX
                 */}
                <div className="mt-5 w-full max-w-md space-y-2">
                  {[
                    { icon: ListTodo, label: "列出本周到期任务", prompt: "列出本周到期的所有任务" },
                    { icon: FileText, label: "生成本周工作周报", prompt: "基于本周完成的任务，生成本周工作周报" },
                    { icon: Lightbulb, label: "梳理活跃项目进度", prompt: "梳理所有活跃项目的当前进度，并指出风险点" },
                  ].map((q) => {
                    const Icon = q.icon;
                    return (
                      <button
                        key={q.label}
                        type="button"
                        data-testid={`ai-quick-q-${q.label}`}
                        onClick={() => {
                          setInput(q.prompt);
                          // 光标定位到 prompt 末尾，方便继续输入
                          requestAnimationFrame(() => {
                            const el = inputRef.current;
                            if (!el) return;
                            el.focus();
                            const pos = q.prompt.length;
                            try {
                              el.setSelectionRange(pos, pos);
                            } catch {
                              /* ignore */
                            }
                          });
                        }}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-left text-xs text-foreground transition-colors",
                          "hover:border-primary/50 hover:bg-secondary",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 flex-shrink-0 text-primary" />
                        <span className="flex-1">{q.label}</span>
                        <ChevronRight className="h-3 w-3 text-muted-foreground" />
                      </button>
                    );
                  })}
                </div>
                {!hasActiveProvider && (
                  <Button asChild variant="outline" size="sm" className="mt-5">
                    <Link to="/settings?category=ai">
                      <SettingsIcon className="mr-1 h-3 w-3" />
                      前往配置
                    </Link>
                  </Button>
                )}
              </div>
            )}
            {messages.map((m, i) => (
              <MessageBubble key={i} message={m} />
            ))}
            {/* v2.26.0 / T-3093-9：删除三点占位动画
             * - 旧逻辑：loading=true 时显示 "..."，等待 LLM 完整返回
             * - 新逻辑：流式开始时 assistant 消息立即推入并实时累积文字，无需占位
             * - 保留 isStreaming 用于 ScrollArea 自动滚到底（useEffect [isStreaming, messages] 触发）
             */}
          </div>
        </ScrollArea>

        {/* 输入栏 */}
        {/* v2.11.5 T-3012：relative 让 SkillCommandPalette 绝对定位到上方 */}
        <div className="relative flex-shrink-0 border-t border-border p-2">
          {/* v2.11.5 T-3012：发送按钮位于输入框居中（items-center） */}
          <div className="flex items-center gap-2">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isStreaming
                  ? "AI 正在回复中…（回车换行，停止后可继续）"
                  : "输入消息，回车发送，Shift+Enter 换行。输入 / 选择技能"
              }
              // v2.11.4 T-3011：自动变高（min/max 由 useLayoutEffect 控制）
              // v2.11.5 T-3012：空态强制 40px，overflow-y 由 useLayoutEffect 控制
              // - 取消 min-h-[40px] 固定值，避免与动态 height 冲突
              // - rows={1} 仅作为初始 SSR 占位
              className="flex-1 resize-none text-xs"
              rows={1}
              disabled={isStreaming}
              data-testid="ai-input"
            />
            {/* v2.26.0 / T-3093-9：流式时显示「停止」按钮（红色 Square），否则显示「发送」 */}
            {isStreaming ? (
              <Button
                size="icon"
                variant="destructive"
                onClick={cancel}
                className="h-8 w-8 flex-shrink-0"
                title="停止生成"
                data-testid="ai-stop"
              >
                <Square className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                size="icon"
                onClick={handleSend}
                disabled={!input.trim()}
                className="h-8 w-8 flex-shrink-0"
                title="发送"
                data-testid="ai-send"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          {/* v2.11.5 T-3012：「/」触发技能命令面板（类似 Trae IDE） */}
          <SkillCommandPalette
            input={input}
            onSelect={handleSelectSkill}
            onClose={() => {
              // 用户 Esc 关闭时：移除 `/xxx` 段
              const lastSlash = input.lastIndexOf("/");
              if (lastSlash >= 0) {
                const before = input.slice(0, lastSlash);
                setInput(before);
              }
            }}
          />
        </div>
      </div>

      {/* v2.11.2 T-3009：新建对话 Dialog（全宽，跟 AI 助理页面一致；最右侧留 pr-1 padding） */}
      <Dialog open={newConvOpen} onOpenChange={setNewConvOpen}>
        <DialogContent
          className="w-[min(672px,calc(100vw-2rem))] pr-1 sm:max-w-2xl"
          data-testid="ai-new-conv-dialog"
          // v2.11.6 T-3013：AI 助理面板打开时，让 Dialog 居中位置避开右侧 320px 面板
          // 用 inline style 覆盖 radix 默认的 left:[50%] + translate-x-[-50%]
          // - AI 面板开启：left: calc(50% - 168px)，translate(-50%, -50%)，整体左移 336px
          // - AI 面板关闭：left: 50%，translate(-50%, -50%)，viewport 中央
          style={{
            left: aiPanelOpen ? "calc(50% - 168px)" : "50%",
            transform: "translate(-50%, -50%)",
          }}
        >
          <DialogHeader>
            <DialogTitle>创建新对话</DialogTitle>
            <DialogDescription>
              为此对话设置一个标题（可后续在历史菜单中重命名）
            </DialogDescription>
          </DialogHeader>
          <Input
            value={newConvTitle}
            onChange={(e) => setNewConvTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleCreateWithTitle();
              }
            }}
            placeholder="例如：本周工作规划"
            autoFocus
            data-testid="ai-new-conv-title"
          />
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setNewConvOpen(false)}
            >
              取消
            </Button>
            <Button
              size="sm"
              onClick={handleCreateWithTitle}
              disabled={!newConvTitle.trim() || createMut.isPending}
              data-testid="ai-new-conv-submit"
            >
              <Plus className="mr-1 h-3 w-3" />
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const isAssistant = message.role === "assistant";
  /**
   * v2.11.4 T-3011：复制反馈状态
   * - 复制成功后 1.5s 显示"已复制"图标，然后恢复
   */
  const [copied, setCopied] = useState(false);
  /**
   * v2.26.0 / T-3093-9：reasoning 折叠面板展开状态
   * - 默认折叠（避免视觉噪音）
   * - 用户点 ChevronUp 展开
   */
  const [reasoningOpen, setReasoningOpen] = useState(false);
  /**
   * v2.26.0 / T-3093-9：是否流式状态（用于 Markdown 降级 + reasoning 面板懒渲染）
   */
  const isStreaming = message.streamState === "streaming";
  const hasReasoning = !!message.reasoning && message.reasoning.length > 0;
  const hasToolCalls = !!message.toolOrder && message.toolOrder.length > 0;

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message.content);
      } else {
        // 兜底：旧浏览器用 execCommand
        const ta = document.createElement("textarea");
        ta.value = message.content;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error("复制失败", err);
    }
  }

  return (
    <div className={cn("group flex items-start gap-2", isUser && "flex-row-reverse")}>
      <div
        className={cn(
          "mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full",
          isUser ? "bg-secondary text-secondary-foreground" : "bg-primary/20 text-primary"
        )}
      >
        {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
      </div>
      <div className="relative max-w-[80%] space-y-2">
        {/* v2.26.0 / T-3093-9：推理内容折叠面板（仅 assistant + 有 reasoning 时显示） */}
        {isAssistant && hasReasoning && (
          <details
            open={reasoningOpen}
            className="rounded-md border border-dashed border-border/60 bg-muted/30 text-xs"
            data-testid="ai-msg-reasoning"
          >
            <summary
              onClick={(e) => {
                e.preventDefault();
                setReasoningOpen((v) => !v);
              }}
              className="flex cursor-pointer items-center gap-1.5 px-2 py-1 text-muted-foreground select-none hover:text-foreground"
            >
              <Brain className="h-3 w-3 flex-shrink-0" />
              <span className="flex-1">思考过程</span>
              {reasoningOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
            </summary>
            <div className="border-t border-border/40 px-2 py-1.5 text-[11px] leading-relaxed text-muted-foreground whitespace-pre-wrap">
              {message.reasoning}
            </div>
          </details>
        )}

        {/* v2.26.0 / T-3093-9：工具调用卡片（按 toolOrder 顺序渲染） */}
        {isAssistant && hasToolCalls && (
          <div className="space-y-1" data-testid="ai-msg-tool-blocks">
            {message.toolOrder!.map((toolId) => {
              const block = message.toolBlocks?.[toolId];
              if (!block) return null;
              return <ToolCallCard key={toolId} block={block} />;
            })}
          </div>
        )}

        <div
          className={cn(
            "whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-xs leading-relaxed",
            isUser ? "bg-primary text-primary-foreground" : "border border-border bg-card",
            // v2.11.4 T-3011：assistant 消息默认无 whitespace-pre-wrap（让 Markdown 排版生效）
            // user 消息保持原样（用户输入的就是纯文本）
            isAssistant && "whitespace-normal",
          )}
        >
          {isAssistant ? (
            // v2.26.0 / T-3093-10：流式时降级为 <pre>（避免 marked 反复解析卡顿）
            <Markdown content={message.content} streaming={isStreaming} />
          ) : (
            message.content
          )}
        </div>
        {/* v2.11.4 T-3011：复制按钮（仅 assistant 消息） */}
        {isAssistant && (
          <button
            type="button"
            onClick={handleCopy}
            title={copied ? "已复制" : "复制回复"}
            data-testid={`ai-msg-copy-${message.content.slice(0, 16)}`}
            className={cn(
              "absolute -bottom-2 -right-2 flex h-6 w-6 items-center justify-center rounded-md border border-border bg-card text-muted-foreground shadow-sm transition-all",
              "opacity-0 group-hover:opacity-100",
              "hover:bg-secondary hover:text-foreground",
              copied && "text-green-600 dark:text-green-400",
            )}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * 工具调用卡片（v2.26.0 / T-3093-9）
 *
 * 紧凑内嵌样式（不抢 Assistant 文本焦点）：
 * - 左侧 Wrench 图标
 * - 中间工具名 + 状态图标
 * - 下方 args 简短预览（取 JSON.stringify 截前 60 字符）
 * - 失败时显示 error 文案
 */
function ToolCallCard({ block }: { block: StreamToolBlock }) {
  const statusIcon = (() => {
    switch (block.status) {
      case "accumulating":
      case "running":
        return <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />;
      case "success":
        return <CheckCircle2 className="h-3 w-3 text-green-600 dark:text-green-400" />;
      case "failed":
        return <XCircle className="h-3 w-3 text-red-600 dark:text-red-400" />;
      default:
        return <Wrench className="h-3 w-3 text-muted-foreground" />;
    }
  })();
  const argsSummary = (() => {
    const text = block.argsText || (block.args ? JSON.stringify(block.args) : "");
    if (!text) return "";
    return text.length > 60 ? text.slice(0, 60) + "…" : text;
  })();
  return (
    <div
      className="flex flex-col gap-0.5 rounded-md border border-border/60 bg-muted/30 px-2 py-1 text-[11px]"
      data-testid={`ai-tool-card-${block.id}`}
    >
      <div className="flex items-center gap-1.5">
        <Wrench className="h-3 w-3 flex-shrink-0 text-primary" />
        <span className="font-medium">{block.name}</span>
        <span className="flex-1" />
        {statusIcon}
        {block.durationMs !== undefined && (
          <span className="text-muted-foreground">{block.durationMs}ms</span>
        )}
      </div>
      {argsSummary && (
        <div className="font-mono text-[10px] text-muted-foreground truncate" title={block.argsText}>
          {argsSummary}
        </div>
      )}
      {block.status === "failed" && block.error && (
        <div className="text-[10px] text-red-600 dark:text-red-400">{block.error}</div>
      )}
    </div>
  );
}
