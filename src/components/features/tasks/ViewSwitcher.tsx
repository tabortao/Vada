/**
 * ViewSwitcher 组件
 *
 * 任务台视图切换器（4 选项）：列表 / 时间轴 / 看板 / 项目。
 * 受控组件（value + onChange）。
 *
 * v2.6.12（T-1060）：移除「日历」Tab。日历功能转移到 /calendar 路由页
 * （4 视图：年/月/周/日程，由 CalendarViewSwitcher 控制），与任务台并列。
 * v2.30.2：新增「时间轴」（甘特视图），放在「列表」右侧。
 */
import { ChartGantt, FolderTree, KanbanSquare, List } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ViewMode } from "@/types/taskView";

// v2.30.7：ViewMode 统一移到 `@/types/taskView`（设置页默认视图也需要该类型）
export type { ViewMode };

interface Props {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
  className?: string;
}

const OPTIONS: { key: ViewMode; label: string; icon: typeof List }[] = [
  { key: "list", label: "列表", icon: List },
  { key: "timeline", label: "时间轴", icon: ChartGantt },
  { key: "kanban", label: "看板", icon: KanbanSquare },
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
