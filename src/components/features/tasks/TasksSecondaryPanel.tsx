import { Inbox, Calendar as CalendarIcon, CalendarDays, ListTodo, PlayCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { useTasksUIStore, type TaskViewKey } from "@/stores/feature";

const items: { key: TaskViewKey; label: string; icon: typeof ListTodo }[] = [
  { key: "all", label: "全部任务", icon: ListTodo },
  { key: "today", label: "今天", icon: CalendarIcon },
  { key: "inbox", label: "收件箱", icon: Inbox },
  { key: "week", label: "本周", icon: CalendarDays },
  { key: "doing", label: "进行中", icon: PlayCircle },
];

export function TasksSecondaryPanel() {
  const view = useTasksUIStore((s) => s.view);
  const setView = useTasksUIStore((s) => s.setView);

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
            </button>
          );
        })}
      </div>
    </div>
  );
}
