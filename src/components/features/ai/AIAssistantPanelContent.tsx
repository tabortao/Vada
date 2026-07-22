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
 * - 发送消息 → ai_chat(conversation_id, user_message) → 后端自动持久化
 */
import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Send,
  Trash2,
  User,
  Sparkles,
  Settings as SettingsIcon,
  Plus,
  ChevronDown,
  MessageCirclePlus,
} from "lucide-react";
import { call } from "@/lib/tauri";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAIStore } from "@/stores/feature";
import { useSettings } from "@/hooks/useSettings";
import { useTasks } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { buildAiContext } from "@/lib/ai_context";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";
import { AIConversationList } from "./AIConversationList";
import {
  useConversations,
  useCreateConversation,
} from "@/hooks/useAiConversations";
import type { ChatOutput } from "@/types/ai";

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export function AIAssistantPanelContent() {
  const { data: settings } = useSettings();
  const { messages, loading, appendMessage, setLoading, clear, currentConversationId, setCurrentConversationId, setMessages } = useAIStore();
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const [input, setInput] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const createMut = useCreateConversation();
  const { data: conversations = [] } = useConversations(false);

  const hasActiveProvider = !!settings?.active_ai;
  const privacyMode = !!settings?.ai_privacy_mode;

  // 当前会话的标题
  const currentTitle = currentConversationId
    ? conversations.find((c) => c.id === currentConversationId)?.title ?? "新对话"
    : "新对话";

  // 自动滚到底部
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, loading]);

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;

    if (privacyMode) {
      appendMessage({ role: "user", content: text });
      appendMessage({
        role: "assistant",
        content: "当前处于 AI 隐私模式（仅本地规则）。请到「设置 → AI 配置」中关闭隐私模式后重试。",
      });
      setInput("");
      return;
    }

    if (!hasActiveProvider) {
      appendMessage({ role: "user", content: text });
      appendMessage({
        role: "assistant",
        content: "尚未配置激活的 AI 供应商。请到「设置 → AI 配置」中新增供应商并设为激活。",
      });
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

    // 立即显示 user 消息（不等后端）
    appendMessage({ role: "user", content: text });
    setInput("");
    setLoading(true);

    try {
      // 构建含项目 / 任务快照的 system prompt
      const context = buildAiContext({ projects, tasks });
      const systemPrompt =
        `你是 Vada AI 助理，拥有当前用户的真实项目与任务数据。\n` +
        `当用户问及具体任务 / 项目时，优先基于以下数据回答（找不到的字段标"未知"）。\n\n` +
        context;
      // v2.11.0 T-3005：用 conversation_id + user_message 流式调用
      // （后端会自动从 DB 加载历史，无需前端传 messages）
      const resp = await call<ChatOutput>("ai_chat", {
        input: {
          system: systemPrompt,
          conversation_id: convId,
          user_message: text,
          // 不传 messages：后端从 DB 加载历史（避免前后端两份状态不一致）
        },
      });
      appendMessage({ role: "assistant", content: resp.reply });
    } catch (err) {
      appendMessage({
        role: "assistant",
        content: `调用失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setLoading(false);
    }
  }

  function handleNewConversation() {
    // 清空 store，会触发"新对话"空状态
    setCurrentConversationId(null);
    setMessages([]);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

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
            disabled={createMut.isPending}
            title="新建对话"
            data-testid="ai-new-conv"
          >
            <MessageCirclePlus className="h-3.5 w-3.5" />
          </Button>

          <div className="ml-1 hidden text-[10px] text-muted-foreground sm:block">
            本地优先 · 云端按需
          </div>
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
              <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                <Bot className="mx-auto mb-2 h-8 w-8 text-primary/50" />
                <p className="font-medium text-foreground">你好，我是 Vada AI 助理</p>
                <p className="mt-1">
                  可问我项目、任务相关问题，或请求生成报告草稿。
                </p>
                {!hasActiveProvider && (
                  <Button asChild variant="outline" size="sm" className="mt-3">
                    <Link to="/settings?category=ai">
                      <SettingsIcon className="mr-1 h-3 w-3" />
                      前往配置
                    </Link>
                  </Button>
                )}
                {conversations.length > 0 && (
                  <p className="mt-3 text-[10px] text-muted-foreground/70">
                    或点上方「▼ 当前标题」切换历史对话
                  </p>
                )}
              </div>
            )}
            {messages.map((m, i) => (
              <MessageBubble key={i} message={m} />
            ))}
            {loading && (
              <div className="flex items-start gap-2">
                <div className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary">
                  <Bot className="h-3.5 w-3.5" />
                </div>
                <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs">
                  <span className="inline-flex gap-1">
                    <Dot delay={0} />
                    <Dot delay={150} />
                    <Dot delay={300} />
                  </span>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        {/* 输入栏 */}
        <div className="flex-shrink-0 border-t border-border p-2">
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="输入消息，回车发送，Shift+Enter 换行"
              className="min-h-[40px] flex-1 resize-none text-xs"
              rows={1}
              disabled={loading}
            />
            <Button
              size="icon"
              onClick={handleSend}
              disabled={!input.trim() || loading}
              className="h-8 w-8"
              title="发送"
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={cn("flex items-start gap-2", isUser && "flex-row-reverse")}>
      <div
        className={cn(
          "mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full",
          isUser ? "bg-secondary text-secondary-foreground" : "bg-primary/20 text-primary"
        )}
      >
        {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
      </div>
      <div
        className={cn(
          "max-w-[80%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-xs leading-relaxed",
          isUser ? "bg-primary text-primary-foreground" : "border border-border bg-card"
        )}
      >
        {message.content}
      </div>
    </div>
  );
}

function Dot({ delay }: { delay: number }) {
  return (
    <span
      className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground"
      style={{ animationDelay: `${delay}ms` }}
    />
  );
}
