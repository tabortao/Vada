/**
 * ViewSwitcher 组件
 *
 * 任务台视图切换器（4 选项）：列表 / 看板 / 日历 / 项目。
 * 受控组件（value + onChange）。
 *
 * v2.1.0 新增「项目」Tab：按 年-周-项目-任务 4 级层级展示。
 */
import { List, KanbanSquare, CalendarDays, FolderTree } from "lucide-react";
import { cn } from "@/lib/cn";

export type ViewMode = "list" | "kanban" | "calendar" | "project";

interface Props {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
  className?: string;
}

const OPTIONS: { key: ViewMode; label: string; icon: typeof List }[] = [
  { key: "list", label: "列表", icon: List },
  { key: "kanban", label: "看板", icon: KanbanSquare },
  { key: "calendar", label: "日历", icon: CalendarDays },
  { key: "project", label: "项目", icon: FolderTree },
];

export function ViewSwitcher({ value, onChange, className }: Props) {
  return (
    <div
      role="group"
      aria-label="视图切换"
      className={cn(
        "inline-flex items-center rounded-md border border-border bg-background p-0.5",
        className
      )}
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            aria-pressed={active}
            data-testid={`view-switcher-${opt.key}`}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            <Icon className="h-3 w-3" />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
