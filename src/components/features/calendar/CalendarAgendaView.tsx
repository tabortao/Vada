/**
 * CalendarAgendaView 组件（v2.6.12 / T-1061）
 *
 * 日历日程视图：按日期分组的时间线。
 *
 * 设计要点（参考滴答清单日程视图截图）：
 * - 每个有任务的天为一个分组，无任务的日期不显示
 * - 每天布局：
 *   - 左侧：大日期数字（dayOfMonth） + 星期（weekdayLabel） + 相对标签（今天/明天/昨天）
 *   - 右侧：时间线任务列表
 *     - 每条：圆点（项目色）+ 时间（如有） + 任务标题（彩色块背景）
 *     - 时间用 taskTimeKey 提取，无时间则不显示时间列
 * - 任务点击 → onOpenDetail（fallback onEdit）
 * - 按日期升序
 */
import { useMemo } from "react";
import { groupAgendaByDay, taskTimeKey } from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";
import { getProjectDisplayColor } from "@/lib/projectColors";

interface Props {
  tasks: Task[];
  projects?: Project[];
  onEdit?: (taskId: string) => void;
  onOpenDetail?: (taskId: string) => void;
}

export function CalendarAgendaView({ tasks, projects, onEdit, onOpenDetail }: Props) {
  const days = useMemo(() => groupAgendaByDay(tasks), [tasks]);

  const projectColorMap = useMemo(() => {
    const m = new Map<string, string>();
    if (projects) {
      for (const p of projects) m.set(p.id, getProjectDisplayColor(p));
    }
    return m;
  }, [projects]);

  if (days.length === 0) {
    return (
      <div
        className="flex h-full items-center justify-center text-sm text-muted-foreground"
        data-testid="calendar-agenda-view"
      >
        暂无任务
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto" data-testid="calendar-agenda-view">
      {days.map((day) => (
        <div
          key={day.key}
          className="flex gap-4"
          data-testid={`cal-agenda-day-${day.key}`}
        >
          {/* 左侧：日期 + 星期 + 相对标签 */}
          <div className="w-20 flex-shrink-0 text-right">
            <div className="text-2xl font-semibold leading-none">{day.dayOfMonth}</div>
            <div className="mt-1 text-xs text-muted-foreground">{day.weekdayLabel}</div>
            {day.relativeLabel && (
              <div className="mt-0.5 text-[10px] font-medium text-primary">
                {day.relativeLabel}
              </div>
            )}
          </div>

          {/* 右侧：任务列表 */}
          <div className="flex-1 space-y-1 border-l-2 border-border pl-4">
            {day.tasks.map((t) => {
              const color = t.project_id ? projectColorMap.get(t.project_id) : undefined;
              const time = taskTimeKey(t);
              return (
                <button
                  key={t.id}
                  onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:opacity-90",
                    t.status === "done" && "line-through opacity-60",
                    t.status === "cancelled" && "line-through opacity-40"
                  )}
                  // v2.6.12：滴答清单风格 — 8% 透明度（更柔和）+ 左侧 2px 色条
                  style={
                    color
                      ? { backgroundColor: `${color}14`, borderLeft: `2px solid ${color}` }
                      : { backgroundColor: "var(--muted)" }
                  }
                  data-testid={`cal-agenda-task-${t.id}`}
                >
                  {color && (
                    <span
                      className="h-2 w-2 flex-shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                  )}
                  {time && (
                    <span className="w-12 flex-shrink-0 text-xs text-muted-foreground tabular-nums">
                      {time}
                    </span>
                  )}
                  <span className="flex-1 truncate">{t.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
