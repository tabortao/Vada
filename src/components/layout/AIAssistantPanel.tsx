/**
 * AI 助理面板（v2.11.0 集成；v2.26.1 / T-3094-4 改造：可拖拽调宽 + 跨会话持久化）
 *
 * - 宽度状态：useState 初始从 localStorage("vada-ai-panel-width") 读取
 * - 拖拽手柄：左侧 4px（cursor: col-resize），280~720px 范围
 * - 持久化：useEffect 监听 width，throttle 500ms 写 localStorage
 * - 不改 stores/ui.ts（按 v2.26.1 plan「建议优先 localStorage 简单方案」原则）
 */
import { ReactNode, useEffect, useRef, useState } from "react";
import { Bot, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useUIStore } from "@/stores/ui";

interface AIAssistantPanelProps {
  children?: ReactNode;
  className?: string;
}

const MIN_W = 280;
const MAX_W = 720;
const DEFAULT_W = 320;
const STORAGE_KEY = "vada-ai-panel-width";

/** 从 localStorage 读取宽度，解析失败时回退默认 320；越界时 clamp 到 [MIN, MAX] */
function loadWidth(): number {
  if (typeof window === "undefined") return DEFAULT_W;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  const n = raw ? parseInt(raw, 10) : NaN;
  if (!Number.isFinite(n)) return DEFAULT_W;
  // v2.26.1 / T-3094-4：越界时 clamp 而非 fallback（保证跨会话记忆不丢失边界状态）
  return Math.min(MAX_W, Math.max(MIN_W, n));
}

export function AIAssistantPanel({ children, className }: AIAssistantPanelProps) {
  const { aiPanelOpen, setAiPanelOpen } = useUIStore();
  const [width, setWidth] = useState<number>(loadWidth);
  // 拖拽起始状态：startX = 鼠标按下时的 X；startWidth = 当前宽度
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  // 持久化：width 变化时 throttle 500ms 写 localStorage
  useEffect(() => {
    const t = window.setTimeout(() => {
      window.localStorage.setItem(STORAGE_KEY, String(width));
    }, 500);
    return () => window.clearTimeout(t);
  }, [width]);

  function onMouseDown(e: React.MouseEvent) {
    dragRef.current = { startX: e.clientX, startWidth: width };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      // 面板在右侧，拖拽手柄在左侧 → 往左拖（clientX 减小）= 宽度增加
      const delta = dragRef.current.startX - ev.clientX;
      const next = Math.min(
        MAX_W,
        Math.max(MIN_W, dragRef.current.startWidth + delta)
      );
      setWidth(next);
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  if (!aiPanelOpen) return null;

  return (
    <aside
      className={cn(
        "relative flex h-full flex-shrink-0 flex-col border-l border-border bg-card",
        className
      )}
      style={{ width }}
      data-testid="ai-panel"
    >
      {/* v2.26.1 / T-3094-4：左侧 4px 拖拽手柄
       * - cursor: col-resize（OS 标准列宽光标）
       * - hover/active 给简单视觉反馈（无动画，YAGNI）
       * - z-10 防止被内容遮挡
       */}
      <div
        aria-label="拖拽调宽"
        data-testid="ai-panel-resize-handle"
        onMouseDown={onMouseDown}
        className="absolute left-0 top-0 z-10 h-full w-1 cursor-col-resize hover:bg-primary/40 active:bg-primary/60"
      />
      <div className="flex h-12 flex-shrink-0 items-center justify-between border-b border-border px-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Bot className="h-4 w-4 text-primary" />
          AI 助理
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={() => setAiPanelOpen(false)}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-hidden">{children}</div>
    </aside>
  );
}
