/**
 * TaskTimeMeta 任务时间信息组件（v2.30.1）
 *
 * 统一任务列表 / 看板卡片的时间展示规则，避免 TaskItem 与 KanbanCard 重复实现：
 * - 未完成任务：显示「开始时间」（started_at）与「结束时间」（due_date）
 *   - 结束时间未定义（due_date = null）时不显示结束时间
 * - 已完成任务：显示点击完成时写入的「完成时间」（completed_at）
 * - 已取消任务：按未完成处理（显示开始 / 结束时间，不显示完成时间）
 *
 * 调用入口：
 * - [TaskItem.tsx](./TaskItem.tsx)（任务台列表 / 项目视图 / 项目详情任务分组）
 * - [KanbanCard.tsx](./KanbanCard.tsx)（任务台看板视图）
 *
 * 日期格式统一走 `lib/format.ts` 的 `formatDateTime`（本地时区 MM-DD HH:mm）。
 */
import { Calendar, CheckCircle2, Clock } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Task } from "@/types/task";

interface Props {
  task: Task;
  /** 是否已完成（由状态字典 kind=completed 判定） */
  isDone: boolean;
  /** 结束时间是否过期（true 时用 destructive 红色强调） */
  overdue?: boolean;
  /** 时间容器（或完成时间项）的附加样式（由父组件传入字号等） */
  className?: string;
}

/**
 * 渲染任务时间信息。
 *
 * @param task 任务 DTO（需要 started_at / due_date / completed_at）
 * @param isDone 是否已完成；true 时只渲染完成时间
 * @param overdue 结束时间是否过期；仅对未完成任务生效
 * @param className 附加到时间容器（或完成时间项）的样式
 * @returns 无可用时间时返回 null（不占位）
 */
export function TaskTimeMeta({ task, isDone, overdue = false, className }: Props) {
  if (isDone) {
    // 防御脏数据：旧任务可能 status=done 但 completed_at 为空
    if (!task.completed_at) return null;
    return (
      <span
        className={cn("inline-flex items-center gap-1", className)}
        title="完成时间"
        data-testid="task-time-completed"
      >
        <CheckCircle2 className="h-3 w-3" />
        完成 {formatDateTime(task.completed_at)}
      </span>
    );
  }

  const hasStart = Boolean(task.started_at);
  const hasEnd = Boolean(task.due_date);
  if (!hasStart && !hasEnd) return null;

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      {hasStart && (
        <span
          className="inline-flex items-center gap-1"
          title="开始时间"
          data-testid="task-time-start"
        >
          <Clock className="h-3 w-3" />
          开始 {formatDateTime(task.started_at)}
        </span>
      )}
      {hasEnd && (
        <span
          className={cn("inline-flex items-center gap-1", overdue && "text-destructive")}
          title="结束时间"
          data-testid="task-time-end"
        >
          <Calendar className="h-3 w-3" />
          结束 {formatDateTime(task.due_date)}
        </span>
      )}
    </span>
  );
}
