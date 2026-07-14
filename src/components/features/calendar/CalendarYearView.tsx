/**
 * CalendarYearView 组件（v2.6.12 / T-1061 / v2.6.13 增强）
 *
 * 日历年视图：4×3 网格 12 个月，每格是一个小月历（6×7 = 42 格）。
 *
 * 设计要点（参考滴答清单年视图截图）：
 * - 12 个月布局成 4 列 3 行
 * - 每格顶部：月份标题（"一月"）+ 7 列周标签（一-日）
 * - 每格主体：6 行日期网格，周末（周六/日）蓝色高亮
 * - 今天日期高亮（primary 色 + 圆点）
 * - 点击某一天 → 触发 onDayClick(date)，由 Calendar 路由打开 TaskFormDialog 并预填 due_date
 *
 * v2.6.13 增强（T-1062）：
 * - **任务热度颜色**（GitHub 风格）：当日任务数越多背景色越深
 *   0 任务：透明 / 1-2 任务：浅色 18% / 3-4：中色 38% / 5+：深色 65%
 *   对应 className `cal-year-heat-{1|3|5}`（在 `globals.css` 中定义）
 * - **紧凑布局**：月份卡片内边距 p-1.5（原本 p-2）+ 字号 9px（原本 10px），
 *   让 12 个月在标准 1280×800 视口内不滚动可见
 * - **去掉 max-w-6xl 限制**：年视图占满内容区宽度（Calendar.tsx 中处理）
 */
import { useMemo } from "react";
import { buildYearMonths, WEEKDAY_LABELS } from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import { cn } from "@/lib/cn";

interface Props {
  /** 当前年份（光标年） */
  year: number;
  /** 任务列表（用于今天高亮 + 任务热度计算） */
  tasks: Task[];
  /** 点击某一天触发（参数为该天的 Date） */
  onDayClick?: (date: Date) => void;
}

/**
 * 根据任务数返回 GitHub 风格的热度等级。
 *
 * - 0 → null（透明，不加 class）
 * - 1-2 → "cal-year-heat-1" 浅色
 * - 3-4 → "cal-year-heat-3" 中色
 * - 5+ → "cal-year-heat-5" 深色
 */
function heatClass(taskCount: number): string | null {
  if (taskCount <= 0) return null;
  if (taskCount <= 2) return "cal-year-heat-1";
  if (taskCount <= 4) return "cal-year-heat-3";
  return "cal-year-heat-5";
}

export function CalendarYearView({ year, tasks, onDayClick }: Props) {
  const months = useMemo(() => buildYearMonths(year, tasks), [year, tasks]);

  return (
    <div
      className="grid h-full grid-cols-4 gap-2"
      data-testid="calendar-year-view"
    >
      {months.map((m) => (
        <div
          key={m.monthIdx}
          className="flex min-h-0 flex-col rounded-lg border border-border p-1.5"
          data-testid={`cal-year-month-${m.monthIdx}`}
        >
          {/* 月份标题 */}
          <div className="mb-1 px-1 text-xs font-semibold">{m.label}</div>
          {/* 7 列周标签 */}
          <div className="mb-0.5 grid grid-cols-7 text-center text-[9px] text-muted-foreground">
            {WEEKDAY_LABELS.map((w) => (
              <div key={w} className="py-0.5">
                {w}
              </div>
            ))}
          </div>
          {/* 6×7 日期网格（仅显示本月范围） */}
          <div className="grid flex-1 grid-cols-7 gap-px text-center text-[9px]">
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
  const heat = heatClass(cell.tasks.length);
  return (
    <button
      type="button"
      onClick={() => onClick?.(cell.date)}
      data-testid={`cal-year-day-${cell.key}`}
      className={cn(
        "aspect-square flex items-center justify-center rounded-sm transition-colors",
        "hover:ring-1 hover:ring-primary/50",
        // 任务热度底色（0 任务时 heat=null，不加 class）
        heat,
        // 周末蓝色
        cell.isWeekend && !cell.isToday && "text-blue-600 dark:text-blue-400",
        // 任务 + 周末：保留蓝色文字
        cell.isWeekend && heat && "text-blue-700 dark:text-blue-200",
        // 今天：primary 高亮（优先级最高，会盖在热度色之上）
        cell.isToday && "bg-primary text-primary-foreground font-semibold hover:bg-primary/90 ring-1 ring-primary"
      )}
    >
      {cell.date.getDate()}
    </button>
  );
}
