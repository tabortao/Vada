import { useEffect, useRef, useState } from "react";
import { Bot, Send, Trash2, User, Sparkles, Settings as SettingsIcon } from "lucide-react";
import { call } from "@/lib/tauri";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAIStore } from "@/stores/feature";
import { useSettings } from "@/hooks/useSettings";
import { useTasks } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { buildAiContext } from "@/lib/ai_context";
import { Link } from "react-router-dom";
import { cn } from "@/lib/cn";

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

interface ChatResponse {
  reply: string;
  model: string;
  provider: string;
}

export function AIAssistantPanelContent() {
  const { data: settings } = useSettings();
  const { messages, loading, appendMessage, setLoading, clear } = useAIStore();
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const hasActiveProvider = !!settings?.active_ai;
  const privacyMode = !!settings?.ai_privacy_mode;

  useEffect(() => {
    // 自动滚到底部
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

    const userMsg: ChatMessage = { role: "user", content: text };
    appendMessage(userMsg);
    setInput("");
    setLoading(true);

    try {
      // 构建含项目 / 任务快照的 system prompt
      const context = buildAiContext({ projects, tasks });
      const systemPrompt =
        `你是 Vada AI 助理，拥有当前用户的真实项目与任务数据。\n` +
        `当用户问及具体任务 / 项目时，优先基于以下数据回答（找不到的字段标"未知"）。\n\n` +
        context;
      const history: ChatMessage[] = [...messages, userMsg]
        .filter((m) => m.role !== "system")
        .map(({ role, content }) => ({ role, content }));
      const resp = await call<ChatResponse>("ai_chat", {
        input: { messages: history, system: systemPrompt },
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

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* 顶部欢迎条 */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span>本地优先 · 云端按需</span>
        </div>
        {messages.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={clear}
            title="清空对话"
          >
            <Trash2 className="mr-1 h-3 w-3" />
            清空
          </Button>
        )}
      </div>

      {/* 消息列表 */}
      <ScrollArea className="flex-1">
        <div ref={scrollRef} className="space-y-3 p-3">
          {messages.length === 0 && (
            <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              <Bot className="mx-auto mb-2 h-8 w-8 text-primary/50" />
              <p className="font-medium text-foreground">你好，我是 Vada AI 助理</p>
              <p className="mt-1">可问我项目、任务相关问题，或请求生成报告草稿。</p>
              {!hasActiveProvider && (
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <Link to="/settings">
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
