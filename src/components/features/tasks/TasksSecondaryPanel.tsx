import { useSearchParams } from "react-router-dom";
import { Inbox, Calendar as CalendarIcon, CalendarDays, ListTodo, PlayCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import type { TaskViewKey } from "@/stores/feature";
import { INBOX_COLOR } from "@/lib/projectColors";

const items: { key: TaskViewKey; label: string; icon: typeof ListTodo }[] = [
  { key: "all", label: "全部任务", icon: ListTodo },
  { key: "today", label: "今天", icon: CalendarIcon },
  { key: "inbox", label: "收件箱", icon: Inbox },
  { key: "week", label: "本周", icon: CalendarDays },
  { key: "doing", label: "进行中", icon: PlayCircle },
];

/**
 * 任务台左侧视图切换面板。
 *
 * 视图状态以 URL searchParams `?view=xxx` 为唯一源（SSOT），
 * 与 Tasks.tsx 中的 `useSearchParams` 读写同一位置，保证两侧同步。
 * 之前用 Zustand store 导致两侧状态不一致（点左侧不刷新任务列表）。
 */
export function TasksSecondaryPanel() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view = (searchParams.get("view") ?? "all") as TaskViewKey;
  const setView = (v: TaskViewKey) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("view", v);
      return next;
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        视图
      </div>
      <div className="flex-1 overflow-y-auto px-2">
        {items.map((it) => {
          const Icon = it.icon;
          return (
            <button
              key={it.key}
              onClick={() => setView(it.key)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-secondary",
                view === it.key && "bg-primary/15 text-primary"
              )}
            >
              <Icon className="h-4 w-4" />
              {it.label}
              {/* v2.6.17：收件箱视图项右侧加 INBOX_COLOR 色点作为视觉锚点 */}
              {it.key === "inbox" && (
                <span
                  className="ml-auto h-2 w-2 flex-shrink-0 rounded-full"
                  style={{ backgroundColor: INBOX_COLOR, border: "1px solid rgba(0,0,0,0.08)" }}
                  aria-label="收件箱颜色"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
