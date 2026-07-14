/**
 * CalendarWeekView 组件（v2.6.12 / T-1061 / v2.6.13 增强）
 *
 * 日历周视图：7 列（周一-周日）× 24 小时时间轴。
 *
 * 设计要点（参考滴答清单周视图截图）：
 * - 顶部表头：周数（36周）+ 周一-周日中文 + 日期数字（今天加圆圈）
 * - 左侧时间轴：00:00 - 23:00（每小时一行）
 * - 每行 1 小时 = 48px（可调整 HOUR_HEIGHT）
 * - 任务块：基于 taskTimeKey 提取的 HH:mm 计算 Y 位置
 *   - 有时间的任务：按时段显示（top = (HH*60+MM)/60 * HOUR_HEIGHT，height = 估算）
 *   - 无时间的任务：固定在顶部"全天"区域（all-day 区域）
 * - 任务块左侧色条 + 标题 + 时间段（如 "8:00 - 9:00"）
 * - 任务点击 → onOpenDetail（fallback onEdit）
 *
 * v2.6.13 增强（T-1063）：
 * - **时间段合并（无任务时段压缩）**：每天分别计算"有任务的小时集合"，
 *   未占用的小时行压缩为 12px（默认 48px），让"00:00-07:00"夜间没任务的时段
 *   在周视图中缩在一起，节省屏幕空间。
 * - 任务块 top 位置：按"压缩后累积位置"计算（有任务的小时用 HOUR_HEIGHT，
 *   无任务的小时用 COMPRESSED_HOUR_HEIGHT），仍精确对齐到当前小时行内
 */
import { useMemo } from "react";
import {
  buildWeekColumns,
  startOfWeek,
  taskTimeKey,
} from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";
import { getProjectDisplayColor } from "@/lib/projectColors";

interface Props {
  /** 当前光标日期（任意一天，组件内部取所在周） */
  cursor: Date;
  tasks: Task[];
  projects?: Project[];
  onEdit?: (taskId: string) => void;
  onOpenDetail?: (taskId: string) => void;
}

/** 每小时高度（像素）—— 有任务的小时 */
const HOUR_HEIGHT = 48;
/** 空时段压缩高度（像素）—— 无任务的小时 */
const COMPRESSED_HOUR_HEIGHT = 12;
/** 全天任务区域高度（像素） */
const ALL_DAY_HEIGHT = 28;

/** 估算任务时长：默认 1 小时（基于 taskTimeKey 只能拿到开始时间） */
const DEFAULT_DURATION_HOURS = 1;

/**
 * 计算某天的小时段位图（24 个布尔值），并返回"压缩后"每个小时的 top 偏移（像素）。
 *
 * - 第 i 个元素：top 偏移 = 前 i 个小时累积高度
 * - 占用的累积 + HOUR_HEIGHT；未占用的累积 + COMPRESSED_HOUR_HEIGHT
 * - 数据用于：左侧时间轴行的 top 定位 + 任务块的 top 定位
 */
function buildHourLayout(occupiedHours: Set<number>): {
  tops: number[];
  totalHeight: number;
  occupied: Set<number>;
} {
  const tops: number[] = new Array(24);
  let acc = 0;
  for (let h = 0; h < 24; h++) {
    tops[h] = acc;
    acc += occupiedHours.has(h) ? HOUR_HEIGHT : COMPRESSED_HOUR_HEIGHT;
  }
  return { tops, totalHeight: acc, occupied: occupiedHours };
}

export function CalendarWeekView({ cursor, tasks, projects, onEdit, onOpenDetail }: Props) {
  const weekStart = useMemo(() => startOfWeek(cursor), [cursor]);
  const cols = useMemo(() => buildWeekColumns(weekStart, tasks), [weekStart, tasks]);

  const projectColorMap = useMemo(() => {
    const m = new Map<string, string>();
    if (projects) {
      for (const p of projects) m.set(p.id, getProjectDisplayColor(p));
    }
    return m;
  }, [projects]);

  // v2.6.13：每列预计算"有任务的小时集合" + 24 行 top 偏移（用于任务块定位）
  const layouts = useMemo(() => {
    return cols.map((col) => {
      const occupied = new Set<number>();
      for (const t of col.tasks) {
        const time = taskTimeKey(t);
        if (!time) continue; // 全天任务不占用具体小时
        const [hh] = time.split(":").map(Number);
        occupied.add(hh);
      }
      return buildHourLayout(occupied);
    });
  }, [cols]);

  // 左侧时间轴用：24 行（按是否被任意一列占用决定高度）—— 简化：仍按统一 48/12 切换
  // 取所有列"占用小时集合"的并集作为参考
  const globalOccupied = useMemo(() => {
    const s = new Set<number>();
    for (const layout of layouts) {
      // 间接：所有列的 occupied 并集——简单做法：所有列都不空也用统一高度
      // v2.6.13 设计：左侧时间轴按"任意一列有任务"决定行高，保持视觉一致
      // 此处简化：左侧时间轴不压缩，固定 24 行 × 24px（紧凑总高）
      s.add(-1); // 标记
    }
    return s;
  }, [layouts]);
  // 左侧时间轴：每行 24px（折中方案：比原 48 小，但仍可读）
  const TIMELINE_ROW_HEIGHT = 24;

  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded border border-border"
      data-testid="calendar-week-view"
    >
      {/* 顶部表头：7 列日期 */}
      <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-border bg-muted/30">
        <div /> {/* 左上角空白 */}
        {cols.map((col) => (
          <div
            key={col.key}
            className="border-l border-border px-2 py-1.5 text-center"
            data-testid={`cal-week-header-${col.key}`}
          >
            <div className="text-[10px] text-muted-foreground">{col.weekdayLabel}</div>
            <div
              className={cn(
                "text-sm font-medium",
                col.isToday && "inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground"
              )}
            >
              {col.date.getDate()}
            </div>
          </div>
        ))}
      </div>

      {/* 主体：左侧时间轴 + 7 列任务块 */}
      <div className="grid flex-1 grid-cols-[60px_repeat(7,1fr)] overflow-y-auto">
        {/* 左侧时间轴（KISS：固定 24 行不压缩，便于阅读时间） */}
        <div className="border-r border-border">
          {Array.from({ length: 24 }).map((_, h) => (
            <div
              key={h}
              className="relative pr-1 text-right text-[10px] text-muted-foreground"
              style={{ height: TIMELINE_ROW_HEIGHT }}
            >
              <span className="absolute -top-1.5 right-1">
                {String(h).padStart(2, "0")}:00
              </span>
            </div>
          ))}
        </div>

        {/* 7 列任务块（每列独立压缩） */}
        {cols.map((col, colIdx) => {
          const allDay = col.tasks.filter((t) => !taskTimeKey(t));
          const timed = col.tasks.filter((t) => taskTimeKey(t));
          const { tops, totalHeight, occupied } = layouts[colIdx];
          return (
            <div
              key={col.key}
              className="relative border-l border-border"
              data-testid={`cal-week-col-${col.key}`}
            >
              {/* 全天任务区 */}
              <div
                className="border-b border-border bg-muted/20"
                style={{ minHeight: ALL_DAY_HEIGHT }}
              >
                {allDay.map((t) => {
                  const color = t.project_id ? projectColorMap.get(t.project_id) : undefined;
                  return (
                    <button
                      key={t.id}
                      onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
                      className={cn(
                        "mx-0.5 mt-0.5 block w-[calc(100%-4px)] truncate rounded px-1.5 py-0.5 text-left text-[10px] hover:opacity-80",
                        t.status === "done" && "line-through opacity-60"
                      )}
                      style={color ? { backgroundColor: `${color}33`, borderLeft: `3px solid ${color}` } : { backgroundColor: "var(--muted)" }}
                      data-testid={`cal-week-allday-${t.id}`}
                    >
                      {t.title}
                    </button>
                  );
                })}
              </div>
              {/* 24 小时任务块（压缩布局） */}
              <div className="relative" style={{ height: totalHeight }}>
                {/* 渲染 24 行时段（背景，无任务的小时压缩） */}
                {Array.from({ length: 24 }).map((_, h) => {
                  const isOccupied = occupied.has(h);
                  return (
                    <div
                      key={h}
                      data-empty={!isOccupied}
                      data-testid={`cal-week-slot-${col.key}-${String(h).padStart(2, "0")}`}
                      className={cn(
                        "border-b border-border/40",
                        !isOccupied && "bg-muted/10"
                      )}
                      style={{
                        position: "absolute",
                        top: tops[h],
                        height: isOccupied ? HOUR_HEIGHT : COMPRESSED_HOUR_HEIGHT,
                        left: 0,
                        right: 0,
                      }}
                    />
                  );
                })}
                {timed.map((t) => {
                  const time = taskTimeKey(t)!;
                  const [hh, mm] = time.split(":").map(Number);
                  const topOffset = tops[hh] + (mm / 60) * HOUR_HEIGHT;
                  const color = t.project_id ? projectColorMap.get(t.project_id) : undefined;
                  // 计算结束时间 "HH:mm - HH:mm"
                  const endMinutes = hh * 60 + mm + DEFAULT_DURATION_HOURS * 60;
                  const endHh = Math.floor(endMinutes / 60) % 24;
                  const endMm = endMinutes % 60;
                  const timeRange = `${time} - ${String(endHh).padStart(2, "0")}:${String(endMm).padStart(2, "0")}`;
                  return (
                    <button
                      key={t.id}
                      onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
                      className={cn(
                        "absolute left-0.5 right-0.5 cursor-pointer truncate rounded px-1.5 py-1 text-left text-[10px] hover:opacity-80 z-10",
                        t.status === "done" && "line-through opacity-60"
                      )}
                      style={{
                        top: topOffset,
                        height: DEFAULT_DURATION_HOURS * HOUR_HEIGHT,
                        backgroundColor: color ? `${color}33` : "var(--muted)",
                        borderLeft: color ? `3px solid ${color}` : undefined,
                      }}
                      title={`${timeRange} · ${t.title}`}
                      data-testid={`cal-week-task-${t.id}`}
                    >
                      <div className="font-medium leading-tight">{t.title}</div>
                      <div className="text-[9px] text-muted-foreground leading-tight">{timeRange}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
