/**
 * CalendarYearView 组件（v2.6.12 / T-1061）
 *
 * 日历年视图：4×3 网格 12 个月，每格是一个小月历（6×7 = 42 格）。
 *
 * 设计要点（参考滴答清单年视图截图）：
 * - 12 个月布局成 4 列 3 行
 * - 每格顶部：月份标题（"一月"）+ 7 列周标签（一-日）
 * - 每格主体：6 行日期网格，周末（周六/日）蓝色高亮
 * - 今天日期高亮（primary 色 + 圆点）
 * - 点击某一天 → 触发 onDayClick(date)，由 Calendar 路由打开 TaskFormDialog 并预填 due_date
 * - KISS：年视图不显示任务（截图中年视图也只显示日期）
 */
import { useMemo } from "react";
import { buildYearMonths, WEEKDAY_LABELS } from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import { cn } from "@/lib/cn";

interface Props {
  /** 当前年份（光标年） */
  year: number;
  /** 任务列表（用于今天高亮；KISS 不在年视图展示任务） */
  tasks: Task[];
  /** 点击某一天触发（参数为该天的 Date） */
  onDayClick?: (date: Date) => void;
}

export function CalendarYearView({ year, tasks, onDayClick }: Props) {
  const months = useMemo(() => buildYearMonths(year, tasks), [year, tasks]);

  return (
    <div
      className="grid grid-cols-4 gap-4"
      data-testid="calendar-year-view"
    >
      {months.map((m) => (
        <div
          key={m.monthIdx}
          className="rounded-lg border border-border p-2"
          data-testid={`cal-year-month-${m.monthIdx}`}
        >
          {/* 月份标题 */}
          <div className="mb-1.5 px-1 text-sm font-semibold">{m.label}</div>
          {/* 7 列周标签 */}
          <div className="mb-1 grid grid-cols-7 text-center text-[10px] text-muted-foreground">
            {WEEKDAY_LABELS.map((w) => (
              <div key={w} className="py-0.5">
                {w}
              </div>
            ))}
          </div>
          {/* 6×7 日期网格（仅显示本月范围） */}
          <div className="grid grid-cols-7 gap-px text-center text-[10px]">
            {m.cells.map((c) => (
              <YearDayCell key={c.key} cell={c} onClick={onDayClick} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function YearDayCell({
  cell,
  onClick,
}: {
  cell: ReturnType<typeof buildYearMonths>[number]["cells"][number];
  onClick?: (date: Date) => void;
}) {
  // 仅渲染本月日期（不显示上月/下月填充），缩进由外层 grid 处理
  if (!cell.inMonth) {
    return <div className="aspect-square" />;
  }
  return (
    <button
      type="button"
      onClick={() => onClick?.(cell.date)}
      data-testid={`cal-year-day-${cell.key}`}
      className={cn(
        "aspect-square flex items-center justify-center rounded transition-colors",
        "hover:bg-secondary",
        cell.isWeekend && "text-blue-600 dark:text-blue-400",
        cell.isToday && "bg-primary text-primary-foreground font-semibold hover:bg-primary/90"
      )}
    >
      {cell.date.getDate()}
    </button>
  );
}
