/**
 * CalendarMonthView 组件（v2.6.12 / T-1061 / v2.6.13 增强 / v2.6.14 增强）
 *
 * 日历月视图：6×7 网格，任务按 due_date 落在对应日期格。
 *
 * 设计要点（参考滴答清单月视图截图）：
 * - 7 列周标签（一-日） + 6×7 = 42 格
 * - 每格顶部：日期数字（今天加粗蓝紫色）
 * - 每格主体：至多 3 个任务标题，更多以 "+N" 提示
 * - 任务左侧色条按项目色
 * - 已完成任务 line-through + 灰色
 * - 周末无特殊高亮（保留空白即可，截图无周末高亮）
 * - 点击任务 → onOpenDetail（fallback onEdit）
 * - 点击日期 → onDayClick（v2.6.12 增强：可打开 TaskFormDialog）
 *
 * v2.6.14 增强（用户反馈）：
 * - **整格可点击创建任务**：原 v2.6.12 只在日期数字 span 上挂 onClick，
 *   用户点击格内空白区域不响应。v2.6.14 把 onClick 提升到整个格子（div），
 *   但通过 e.stopPropagation() 阻止任务块按钮的冒泡，
 *   保证"点任务 → 任务详情；点空白 → 新建任务"。
 *
 * 数据流：tasks / projects / cursor / onEdit / onOpenDetail / onDayClick
 *
 * v2.30.9 增强：
 * - 「今天」基准改由 `useToday()` 注入 `buildMonthGrid`，跨天 / 休眠唤醒 / 时区变化后自动刷新
 * - 今天视觉标记：日期数字加**实心主色圆点**（反色文字）+ 整格极淡主色底，
 *   与 hover（`bg-secondary/30`）、任务色块等其他状态可区分
 *
 * v2.32.2：
 * - 新增 `hideWeekends`（来自 设置 → 通用 → 日历隐藏周末）：
 *   开启后只渲染周一至周五（列头 5 个 + 6×5=30 格），周末格与任务不展示
 */
import { useMemo } from "react";
import { useToday } from "@/hooks/useToday";
import {
  buildMonthGrid,
  WEEKDAY_LABELS,
  taskTimeKey,
} from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";
import { getProjectDisplayColor, getTaskDisplayColor } from "@/lib/projectColors";

interface Props {
  /** 当前光标月份（任意一天，组件内部取年月） */
  cursor: Date;
  /** 任务列表 */
  tasks: Task[];
  /** 项目列表（用于按项目色渲染任务） */
  projects?: Project[];
  /** 点击任务触发（优先 onOpenDetail，fallback onEdit） */
  onEdit?: (taskId: string) => void;
  onOpenDetail?: (taskId: string) => void;
  /** v2.6.12 新增：点击日期格触发（用于打开新建任务对话框并预填 due_date） */
  onDayClick?: (date: Date) => void;
  /** v2.32.2：是否隐藏周六、周日（设置 → 通用 → 日历隐藏周末） */
  hideWeekends?: boolean;
}

const MAX_TASKS_PER_CELL = 3;

export function CalendarMonthView({
  cursor,
  tasks,
  projects,
  onEdit,
  onOpenDetail,
  onDayClick,
  hideWeekends = false,
}: Props) {
  // v2.30.9：跨天 / 休眠唤醒后自动刷新「今天」基准（旧实现挂载时取一次快照）
  const today = useToday();
  const cells = useMemo(
    () => buildMonthGrid(cursor.getFullYear(), cursor.getMonth(), tasks, today),
    [cursor, tasks, today]
  );

  // v2.32.2：隐藏周末 → 只保留周一至周五（列头同步变为 5 列）
  const weekdayLabels = hideWeekends ? WEEKDAY_LABELS.slice(0, 5) : WEEKDAY_LABELS;
  const visibleCells = useMemo(
    () =>
      hideWeekends
        ? cells.filter((c) => c.date.getDay() !== 0 && c.date.getDay() !== 6)
        : cells,
    [cells, hideWeekends]
  );
  /** 网格列数：5 列（隐藏周末）或 7 列 */
  const gridColsClass = hideWeekends ? "grid-cols-5" : "grid-cols-7";

  // v2.6.12：项目 ID → 颜色映射（含未设置颜色时的兜底哈希色）
  const projectColorMap = useMemo(() => {
    const m = new Map<string, string>();
    if (projects) {
      for (const p of projects) {
        m.set(p.id, getProjectDisplayColor(p));
      }
    }
    return m;
  }, [projects]);

  return (
    <div className="flex h-full flex-col" data-testid="calendar-month-view">
      <div
        className={cn(
          "grid border-b border-border text-center text-xs text-muted-foreground",
          gridColsClass
        )}
      >
        {weekdayLabels.map((w) => (
          <div key={w} className="py-1.5">
            {w}
          </div>
        ))}
      </div>

      <div
        className={cn(
          "grid flex-1 grid-rows-6 gap-px overflow-hidden rounded border border-border bg-border",
          gridColsClass
        )}
      >
        {visibleCells.map((c) => (
          <MonthCell
            key={c.key}
            cell={c}
            onEdit={onEdit}
            onOpenDetail={onOpenDetail}
            onDayClick={onDayClick}
            projectColorMap={projectColorMap}
          />
        ))}
      </div>
    </div>
  );
}

interface CellProps {
  cell: ReturnType<typeof buildMonthGrid>[number];
  onEdit?: (taskId: string) => void;
  onOpenDetail?: (taskId: string) => void;
  onDayClick?: (date: Date) => void;
  projectColorMap: Map<string, string>;
}

function MonthCell({ cell, onEdit, onOpenDetail, onDayClick, projectColorMap }: CellProps) {
  const shown = cell.tasks.slice(0, MAX_TASKS_PER_CELL);
  const more = cell.tasks.length - shown.length;
  return (
    <div
      data-testid={`cal-month-day-${cell.key}`}
      // v2.6.14 增强：整格可点击创建任务
      // - 仅本月格允许点击（inMonth=false 的填充格不响应）
      // - 任务按钮 onClick 已 stopPropagation，所以点任务不会冒泡到此处
      className={cn(
        "flex min-h-[80px] flex-col gap-0.5 p-1 text-xs",
        // v2.30.9：今天整格极淡主色底（比 hover 更轻，且与 bg-background 互斥，避免同类覆盖）
        !cell.inMonth && "bg-muted/30 text-muted-foreground",
        cell.inMonth && cell.isToday && "bg-primary/[0.04]",
        cell.inMonth && !cell.isToday && "bg-background",
        cell.inMonth && onDayClick && "cursor-pointer hover:bg-secondary/30 transition-colors"
      )}
      onClick={cell.inMonth ? () => onDayClick?.(cell.date) : undefined}
    >
      {/* 日期 + 点击空白区域触发 onDayClick（v2.6.14：整格已挂 onClick，span 保留 hover 视觉） */}
      <div className="flex items-center justify-between">
        <span
          className={cn(
            "text-right flex-1 rounded px-1",
            cell.isToday && "font-semibold text-primary",
            cell.isWeekend && !cell.isToday && "text-blue-600 dark:text-blue-400"
          )}
          data-testid={`cal-month-day-label-${cell.key}`}
        >
          {cell.isToday ? (
            // v2.30.9：今天的实心主色圆点（反色文字，一眼可辨）
            <span
              className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1 text-primary-foreground shadow-sm"
              data-testid={`cal-month-today-badge-${cell.key}`}
            >
              {cell.date.getDate()}
            </span>
          ) : (
            cell.date.getDate()
          )}
        </span>
      </div>
      <div className="flex flex-col gap-0.5 overflow-hidden">
        {shown.map((t) => {
          // v2.6.17：收件箱任务也用 INBOX_COLOR
          const color = getTaskDisplayColor(t, projectColorMap);
          const time = taskTimeKey(t);
          // v2.6.17：收件箱用 rgb 不用加 1A 透明度（本身已浅）
          const bg = color
            ? color.startsWith("rgb")
              ? color
              : `${color}1A`
            : "var(--muted)";
          return (
            <button
              key={t.id}
              // v2.6.14：阻止冒泡到外层 onDayClick
              // - 不加 stopPropagation 时，点任务会同时触发 onOpenDetail 和 onDayClick
              // - 这是用户最反感的"点 A 弹 B"问题，必须严格隔离
              onClick={(e) => {
                e.stopPropagation();
                (onOpenDetail ?? onEdit)?.(t.id);
              }}
              className={cn(
                "cursor-pointer truncate rounded px-1 text-left text-[11px] hover:opacity-80",
                t.status === "done" && "line-through text-muted-foreground",
                t.status === "cancelled" && "line-through text-muted-foreground opacity-70"
              )}
              // v2.6.12：滴答清单风格 — 彩色背景（10% 透明）+ 左侧 2px 色条
              // v2.6.17：收件箱（rgb 颜色）不再加 1A 透明度
              style={
                color
                  ? {
                      backgroundColor: bg,
                      borderLeft: `2px solid ${color}`,
                      paddingLeft: "4px",
                    }
                  : { backgroundColor: "var(--muted)" }
              }
              title={`${time ? `${time} ` : ""}${t.title}`}
              data-testid={`cal-month-task-${t.id}`}
            >
              {time && <span className="text-muted-foreground">{time} </span>}
              {t.title}
            </button>
          );
        })}
        {more > 0 && (
          <div className="text-[10px] text-muted-foreground">+{more}</div>
        )}
      </div>
    </div>
  );
}
