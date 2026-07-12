import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  MoreHorizontal,
  Calendar,
  Flag,
  FolderInput,
  Trash2,
  Circle,
  LoaderCircle,
  CheckCircle2,
  XCircle,
  Bell,
  BellRing,
  Hourglass,
} from "lucide-react";
import {
  formatDate,
  isOverdue,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
  TASK_STATUS_COLORS,
  TASK_STATUS_ICONS,
  TASK_STATUS_LABELS,
} from "@/lib/format";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";
import { useState, useCallback } from "react";
import { useReminder } from "@/hooks/useReminder";
import { useUpdateTask, useSetTaskStatus } from "@/hooks/useTasks";
import { useStartFocus, useStopFocus, useFocusStats } from "@/hooks/useFocus";
import { sendFloatingBallState } from "@/lib/floatingBall";
import { ReminderDialog } from "@/components/features/tasks/ReminderDialog";

interface Props {
  task: Task;
  projectName?: string;
  onComplete: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (projectId: string | null) => void;
  onOpenDetail?: (taskId: string) => void;
  projects: Project[];
}

export function TaskItem({
  task,
  projectName,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  projects,
}: Props) {
  const isDone = task.status === "done";
  const isCancelled = task.status === "cancelled";
  // 视觉状态：已完成 / 已取消都降低活跃感，但保留状态标签可见
  const dimmed = isDone || isCancelled;
  // 当前任务状态元数据
  const statusColor = TASK_STATUS_COLORS[task.status] ?? TASK_STATUS_COLORS.todo;
  const StatusIcon = TASK_STATUS_ICONS[task.status] ?? TASK_STATUS_ICONS.todo;

  // 提醒
  const [reminderOpen, setReminderOpen] = useState(false);
  const { data: reminder } = useReminder(task.id);
  const hasReminder = !!reminder;

  // 更新任务（优先级）
  const updateTask = useUpdateTask();

  // 状态切换
  const setStatus = useSetTaskStatus();

  // 自由计时
  const { data: stats } = useFocusStats();
  const startFocus = useStartFocus();
  const stopFocus = useStopFocus();

  /** 启动自由计时（效果与任务详情面板中「自由计时」一致） */
  const handleStartFree = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    const current = stats?.current_session ?? null;
    try {
      // 如果当前有别的 session 在跑，先停掉它
      if (current && current.task_id !== task.id) {
        try {
          await stopFocus.mutateAsync({
            id: current.id,
            interrupted: true,
            interrupt_reason: "switch_task",
          });
        } catch {
          // 忽略
        }
      }
      const session = await startFocus.mutateAsync({ task_id: task.id, mode: "free" });
      setTimeout(() => {
        void sendFloatingBallState({
          mode: "free",
          task_title: task.title,
          seconds: 0,
          total_seconds: 0,
          running: true,
          paused: false,
          session_id: session.id,
        });
      }, 300);
    } catch (err) {
      console.error("启动自由计时失败:", err);
    }
  }, [task.id, task.title, stats, startFocus, stopFocus]);

  /** 更新优先级 */
  const handlePriorityChange = useCallback((priority: number) => {
    updateTask.mutate({ id: task.id, input: { priority } });
  }, [task.id, updateTask]);

  /** 更新状态 */
  const handleStatusChange = useCallback((status: string) => {
    setStatus.mutate({ id: task.id, status });
  }, [task.id, setStatus]);

  return (
    <>
    <div
      className={cn(
        "group flex cursor-pointer items-center gap-3 rounded-md border border-transparent px-2 py-1.5 transition-colors hover:border-border hover:bg-secondary/40",
        dimmed && "opacity-70"
      )}
      onClick={() => onOpenDetail?.(task.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpenDetail?.(task.id);
      }}
      role="button"
      tabIndex={0}
      data-testid="task-item"
    >
      {/* 优先级色条 */}
      <div
        className={cn("h-8 w-1 flex-shrink-0 rounded-sm", `priority-p${task.priority}-bar`)}
        title={PRIORITY_LABELS[task.priority]}
      />

      <div onClick={(e) => e.stopPropagation()}>
        <Checkbox checked={isDone} onCheckedChange={onComplete} />
      </div>

      <div className="flex-1 min-w-0">
        <div
          className={cn(
            "truncate text-sm",
            isDone && "line-through text-muted-foreground"
          )}
        >
          {task.title}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          {/* 状态标签 — 彩色图标 + 中文 */}
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-sm px-1 py-0.5 font-medium",
              statusColor.bg,
              statusColor.text
            )}
            title={`状态: ${TASK_STATUS_LABELS[task.status] ?? task.status}`}
            data-testid="task-status-badge"
          >
            <StatusIcon className="h-2.5 w-2.5" />
            {TASK_STATUS_LABELS[task.status] ?? task.status}
          </span>
          {projectName && (
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {projectName}
            </span>
          )}
          {task.due_date && (
            <span
              className={cn(
                "flex items-center gap-1",
                isOverdue(task.due_date) && !dimmed && "text-destructive"
              )}
            >
              <Calendar className="h-3 w-3" />
              {formatDate(task.due_date)}
            </span>
          )}
          {task.priority <= 1 && (
            <Badge variant={task.priority === 0 ? "destructive" : "warning"} className="text-[10px]">
              <Flag className="mr-1 h-2.5 w-2.5" />
              {PRIORITY_LABELS[task.priority]}
            </Badge>
          )}
        </div>
      </div>

      {/* 自由计时图标 */}
      <div onClick={(e) => e.stopPropagation()}>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 opacity-0 group-hover:opacity-100"
          onClick={handleStartFree}
          disabled={startFocus.isPending}
          title="启动自由计时"
          data-testid="free-timer-btn"
        >
          <Hourglass className="h-4 w-4" />
        </Button>
      </div>

      {/* 提醒图标 */}
      <div onClick={(e) => e.stopPropagation()}>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 opacity-0 group-hover:opacity-100"
          onClick={() => setReminderOpen(true)}
          title={hasReminder ? "修改提醒" : "设置提醒"}
          data-testid="reminder-btn"
        >
          {hasReminder ? (
            <BellRing className="h-4 w-4 text-amber-500" />
          ) : (
            <Bell className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* 优先级下拉 */}
      <div onClick={(e) => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 opacity-0 group-hover:opacity-100"
              title={`优先级: ${PRIORITY_LABELS[task.priority]}`}
              data-testid="priority-btn"
            >
              <Flag className="h-4 w-4" style={{ color: PRIORITY_COLORS[task.priority] }} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>设置优先级</DropdownMenuLabel>
            {([0, 1, 2, 3] as const).map((p) => (
              <DropdownMenuItem
                key={p}
                onSelect={() => handlePriorityChange(p)}
                className={cn(task.priority === p && "font-medium")}
              >
                <span
                  className="mr-2 h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: PRIORITY_COLORS[p] }}
                />
                {PRIORITY_LABELS[p]}
                {task.priority === p && " ✓"}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* 状态下拉 */}
      <div onClick={(e) => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 opacity-0 group-hover:opacity-100"
              title={`状态: ${TASK_STATUS_LABELS[task.status] ?? task.status}`}
              data-testid="status-btn"
            >
              <StatusIcon className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>设置状态</DropdownMenuLabel>
            {(["todo", "doing", "done", "cancelled"] as const).map((s) => {
              const c = TASK_STATUS_COLORS[s];
              const I = TASK_STATUS_ICONS[s];
              return (
                <DropdownMenuItem
                  key={s}
                  onSelect={() => handleStatusChange(s)}
                  className={cn(task.status === s && "font-medium")}
                >
                  <I className={cn("mr-2 h-4 w-4", c.text)} />
                  {TASK_STATUS_LABELS[s]}
                  {task.status === s && " ✓"}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div onClick={(e) => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>编辑</DropdownMenuItem>
            <DropdownMenuLabel>移动到项目</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onMove(null)}>📥 收件箱</DropdownMenuItem>
            <DropdownMenuSeparator />
            {projects.map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => onMove(p.id)}>
                {p.name}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={onDelete}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 h-3.5 w-3.5" />
              删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>

    <ReminderDialog
      open={reminderOpen}
      onOpenChange={setReminderOpen}
      task={task}
    />
    </>
  );
}
