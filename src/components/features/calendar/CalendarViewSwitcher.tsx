/**
 * CalendarViewSwitcher 组件（v2.6.12 / T-1061）
 *
 * 日历 4 视图切换器（年 / 月 / 周 / 日程）。
 * 受控组件（value + onChange）。
 *
 * 位置：日历内容区上方居中（参考滴答清单截图）。
 * 样式：胶囊容器 + 当前项高亮，圆角矩形外观。
 */
import { cn } from "@/lib/cn";

export type CalendarViewMode = "year" | "month" | "week" | "agenda";

interface Props {
  value: CalendarViewMode;
  onChange: (v: CalendarViewMode) => void;
  className?: string;
}

const OPTIONS: { key: CalendarViewMode; label: string }[] = [
  { key: "year", label: "年视图" },
  { key: "month", label: "月视图" },
  { key: "week", label: "周视图" },
  { key: "agenda", label: "日程视图" },
];

export function CalendarViewSwitcher({ value, onChange, className }: Props) {
  return (
    <div
      role="group"
      aria-label="日历视图切换"
      data-testid="calendar-view-switcher"
      className={cn(
        "inline-flex items-center rounded-full border border-border bg-background p-0.5 shadow-sm",
        className
      )}
    >
      {OPTIONS.map((opt) => {
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            aria-pressed={active}
            data-testid={`cal-view-${opt.key}`}
            className={cn(
              "inline-flex items-center rounded-full px-3.5 py-1 text-xs font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
