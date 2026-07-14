/**
 * CalendarWeekView 组件（v2.6.12 / T-1061）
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

/** 每小时高度（像素） */
const HOUR_HEIGHT = 48;
/** 全天任务区域高度（像素） */
const ALL_DAY_HEIGHT = 28;

/** 估算任务时长：默认 1 小时（基于 taskTimeKey 只能拿到开始时间） */
const DEFAULT_DURATION_HOURS = 1;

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
        {/* 左侧时间轴 */}
        <div className="border-r border-border">
          {Array.from({ length: 24 }).map((_, h) => (
            <div
              key={h}
              className="relative pr-1 text-right text-[10px] text-muted-foreground"
              style={{ height: HOUR_HEIGHT }}
            >
              <span className="absolute -top-1.5 right-1">
                {String(h).padStart(2, "0")}:00
              </span>
            </div>
          ))}
        </div>

        {/* 7 列任务块 */}
        {cols.map((col) => {
          const allDay = col.tasks.filter((t) => !taskTimeKey(t));
          const timed = col.tasks.filter((t) => taskTimeKey(t));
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
              {/* 24 小时任务块 */}
              <div className="relative" style={{ height: 24 * HOUR_HEIGHT }}>
                {timed.map((t) => {
                  const time = taskTimeKey(t)!;
                  const [hh, mm] = time.split(":").map(Number);
                  const top = ((hh * 60 + mm) / 60) * HOUR_HEIGHT;
                  const color = t.project_id ? projectColorMap.get(t.project_id) : undefined;
                  // v2.6.12：滴答清单风格 — 计算结束时间 "HH:mm - HH:mm"
                  const endMinutes = hh * 60 + mm + DEFAULT_DURATION_HOURS * 60;
                  const endHh = Math.floor(endMinutes / 60) % 24;
                  const endMm = endMinutes % 60;
                  const timeRange = `${time} - ${String(endHh).padStart(2, "0")}:${String(endMm).padStart(2, "0")}`;
                  return (
                    <button
                      key={t.id}
                      onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
                      className={cn(
                        "absolute left-0.5 right-0.5 cursor-pointer truncate rounded px-1.5 py-1 text-left text-[10px] hover:opacity-80",
                        t.status === "done" && "line-through opacity-60"
                      )}
                      style={{
                        top,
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
