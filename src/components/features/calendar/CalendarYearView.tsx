/**
 * CalendarYearView 组件（v2.6.12 / T-1061 / v2.6.13 增强 / v2.6.14 增强）
 *
 * 日历年视图：4×3 网格 12 个月，每格是一个小月历（6×7 = 42 格）。
 *
 * 设计要点（参考滴答清单年视图截图）：
 * - 12 个月布局成 4 列 3 行
 * - 每格顶部：月份标题（"一月"）+ 7 列周标签（一-日）
 * - 每格主体：6 行日期网格，周末（周六/日）蓝色高亮
 * - 今天日期高亮（primary 色 + 圆角方框 + 内阴影）
 * - 点击某一天 → 触发 onDayClick(date)，由 Calendar 路由打开 TaskFormDialog 并预填 due_date
 *
 * v2.6.13 增强（T-1062）：
 * - **任务热度颜色**（GitHub 风格）：当日任务数越多背景色越深
 *   0 任务：透明 / 1-2 任务：浅色 18% / 3-4：中色 38% / 5+：深色 65%
 *   对应 className `cal-year-heat-{1|3|5}`（在 `globals.css` 中定义）
 * - **紧凑布局**：月份卡片内边距 p-1.5（原本 p-2）+ 字号 9px（原本 10px），
 *   让 12 个月在标准 1280×800 视口内不滚动可见
 * - **去掉 max-w-6xl 限制**：年视图占满内容区宽度（Calendar.tsx 中处理）
 *
 * v2.6.14 增强（用户反馈）：
 * - **修复日期超出月轮廓**：去除 `aspect-square`（强制 1:1 宽高比），
 *   改用 `grid-rows-6 auto-rows-fr` 让 6 行均分父级高度，每格不再越界
 * - **今天的明确颜色框**：用 `ring-2 ring-primary ring-offset-1` 替代 `ring-1`，
 *   配合 `bg-primary` 背景形成清晰的"今日"标记
 *
 * v2.30.9 增强：
 * - **「今天」跨天刷新**：从 `useToday()` 取基准并透传给 `buildYearMonths`，
 *   不再在组件挂载时固化 `new Date()` 快照（休眠唤醒 / 跨天 / 时区变化后自动校准）
 * - **今天不再套热度色**：此前 today 格同时带 `cal-year-heat-*`（同层 utilities 后定义，
 *   会覆盖 `bg-primary`），有任务时反而看不出今天；现在 today 优先，热度只作用于非今天
 * - **柔和主色标记**：整格保留实心主色填充 + 内嵌 ring + 阴影，日期数字反色，
 *   与浅淡暖色主题协调且一眼可辨
 */
import { useMemo } from "react";
import { useToday } from "@/hooks/useToday";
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
  // v2.30.9：跨天 / 休眠唤醒后自动刷新「今天」基准（旧实现挂载时取一次快照）
  const today = useToday();
  const months = useMemo(() => buildYearMonths(year, tasks, today), [year, tasks, today]);

  return (
    <div
      className="grid h-full grid-cols-4 gap-2"
      data-testid="calendar-year-view"
    >
      {months.map((m) => (
        <div
          key={m.monthIdx}
          className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border p-1.5"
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
          {/* 6×7 日期网格（仅显示本月范围）
           *  v2.6.14 增强：用 `grid-rows-6 auto-rows-fr` 让 6 行均分父级高度，
           *  配合 min-w-0/min-h-0 + overflow-hidden 父级，确保每格大小一致、
           *  不会因为 aspect-square 在窄列里被强制拉宽而溢出。
           */}
          <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6 auto-rows-fr gap-px text-center text-[9px]">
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
  // v2.6.14 修复：去掉 aspect-square（会让格子在窄列里被拉宽到与高度一致，
  //   在紧凑的年视图里造成数字溢出格框），改用 min-w-0/min-h-0 让格子完全
  //   跟随外层 grid-rows-6 auto-rows-fr 的均分尺寸。
  if (!cell.inMonth) {
    return <div className="min-w-0 min-h-0" />;
  }
  // v2.30.9：今天优先 —— 不再叠加热度色。
  // 原因：`cal-year-heat-*` 与 `bg-primary` 同属 utilities 层，热度类在 globals.css 中后定义，
  // 会覆盖 today 的 `bg-primary`，导致"今天有任务时反而看不出今天"。今天格不套热度即可避免。
  const heat = cell.isToday ? null : heatClass(cell.tasks.length);
  return (
    <button
      type="button"
      onClick={() => onClick?.(cell.date)}
      data-testid={`cal-year-day-${cell.key}`}
      className={cn(
        // 基础布局：占满父级均分尺寸，去掉 aspect-square 防止溢出
        "flex min-w-0 min-h-0 items-center justify-center rounded-sm transition-colors overflow-hidden",
        "hover:ring-1 hover:ring-primary/50",
        // 任务热度底色（0 任务时 heat=null，不加 class）
        heat,
        // 周末蓝色
        cell.isWeekend && !cell.isToday && "text-blue-600 dark:text-blue-400",
        // 任务 + 周末：保留蓝色文字
        cell.isWeekend && heat && "text-blue-700 dark:text-blue-200",
        // v2.30.9：今天的明确标记
        // - 实心主色填充 + 反色文字，在 9px 小格子里也是最强对比
        // - ring 改为 ring-inset：旧 ring-offset 会被父级 overflow-hidden 裁掉
        // - shadow-sm 给小格子一点立体感
        cell.isToday &&
          "bg-primary font-semibold text-primary-foreground shadow-sm ring-1 ring-inset ring-primary/70 hover:bg-primary/90"
      )}
    >
      {cell.date.getDate()}
    </button>
  );
}
