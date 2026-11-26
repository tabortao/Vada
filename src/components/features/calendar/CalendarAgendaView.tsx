/**
 * CalendarAgendaView 组件（v2.6.12 / T-1061 / v2.6.13 增强 / v2.14.0 右键菜单增强）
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
 * - 任务右键 → TaskContextMenu（编辑 / 复制 / 置顶 / 移动 / 删除 / 提醒 / 优先级 / 标签 / 开始专注）
 *   v2.14.0（T-3050）新增 4 个子菜单，全部可选
 * - v2.6.13：按日期**倒序**（最新任务在前）+ 同日内任务按时间**倒序**（最晚在前）
 *
 * v2.30.9：`groupAgendaByDay` 的「今天」基准改由 `useToday()` 注入，
 * 跨天 / 休眠唤醒后「今天 / 明天 / 昨天」标签自动校准。
 */
import { useMemo } from "react";
import { useToday } from "@/hooks/useToday";
import { groupAgendaByDay, taskTimeKey } from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";
import { cn } from "@/lib/cn";
import { getProjectDisplayColor, getTaskDisplayColor } from "@/lib/projectColors";
import { TaskContextMenu } from "@/components/features/tasks/TaskContextMenu";

interface Props {
  tasks: Task[];
  projects?: Project[];
  /** 标签全量列表（v2.14.0 T-3050：用于右键菜单「标签」子菜单） */
  tags?: Tag[];
  onEdit?: (taskId: string) => void;
  onOpenDetail?: (taskId: string) => void;
  /** v2.6.13：右键菜单 — 删除回调（与任务台一致） */
  onDelete?: (taskId: string) => void;
  /** v2.6.13：右键菜单 — 置顶/取消置顶（切换 is_favorite） */
  onPin?: (taskId: string) => void;
  /** v2.6.13：右键菜单 — 移动到项目（projectId=null 表示收件箱） */
  onMove?: (taskId: string, projectId: string | null) => void;
  // v2.14.0 T-3050：右键菜单 4 个新子菜单回调
  onSetReminder?: (taskId: string) => void;
  onSetPriority?: (taskId: string, priority: number) => void;
  onSetTags?: (taskId: string, tagIds: string[]) => void;
  onStartFocus?: (taskId: string, mode: "pomodoro" | "free") => void;
}

export function CalendarAgendaView({
  tasks,
  projects,
  tags,
  onEdit,
  onOpenDetail,
  onDelete,
  onPin,
  onMove,
  onSetReminder,
  onSetPriority,
  onSetTags,
  onStartFocus,
}: Props) {
  // v2.30.9：跨天 / 休眠唤醒后自动刷新「今天」基准
  const today = useToday();
  const days = useMemo(() => groupAgendaByDay(tasks, today), [tasks, today]);

  const projectColorMap = useMemo(() => {
    const m = new Map<string, string>();
    if (projects) {
      for (const p of projects) m.set(p.id, getProjectDisplayColor(p));
    }
    return m;
  }, [projects]);

  // v2.6.13：右键菜单的 projects 列表（TaskContextMenu 需要数组）
  const projectsArr = useMemo(() => projects ?? [], [projects]);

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
              // v2.6.17：收件箱任务也用 INBOX_COLOR
              const color = getTaskDisplayColor(t, projectColorMap);
              const time = taskTimeKey(t);

              // v2.6.13：单条任务的渲染块，抽出便于包 TaskContextMenu
              const taskButton = (
                <button
                  onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:opacity-90",
                    t.status === "done" && "line-through opacity-60",
                    t.status === "cancelled" && "line-through opacity-40"
                  )}
                  // v2.6.12：滴答清单风格 — 8% 透明度（更柔和）+ 左侧 2px 色条
                  // v2.6.17：收件箱（rgb）不再加 14 透明度
                  style={
                    color
                      ? {
                          backgroundColor: color.startsWith("rgb") ? color : `${color}14`,
                          borderLeft: `2px solid ${color}`,
                        }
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

              // v2.6.13：右键菜单 — 只要传了 projects（让 TaskContextMenu 能渲染项目列表）就启用
              // 这样即使只传 onEdit，右键菜单中的「编辑」按钮也能触发回调
              if (projectsArr.length > 0) {
                return (
                  <TaskContextMenu
                    key={t.id}
                    task={t}
                    projects={projectsArr}
                    tags={tags}
                    onEdit={() => onEdit?.(t.id)}
                    onPin={() => onPin?.(t.id)}
                    onMove={(projectId) => onMove?.(t.id, projectId)}
                    onDelete={() => onDelete?.(t.id)}
                    onSetReminder={() => onSetReminder?.(t.id)}
                    onSetPriority={(priority) => onSetPriority?.(t.id, priority)}
                    onSetTags={(tagIds) => onSetTags?.(t.id, tagIds)}
                    onStartFocus={(mode) => onStartFocus?.(t.id, mode)}
                  >
                    {taskButton}
                  </TaskContextMenu>
                );
              }

              return <div key={t.id}>{taskButton}</div>;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
