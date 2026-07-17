/**
 * TaskItem 任务行组件
 *
 * v2.6.20（T-1071）：状态从硬编码 TASK_STATUS_LABELS / COLORS / ICONS 改为
 * 从 task_statuses 字典动态拉取，label / color / icon 用户可改。
 *
 * - 状态色点 / 徽章：从 statusMap 查 → fallback 字典
 * - 状态下拉选项：useTaskStatusOptions() 动态渲染
 * - 项目色点（v2.6.20 修复）：用 project.color（如果传入）或 INBOX_COLOR
 *   而不是固定的 `bg-primary`
 */
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu as DropdownMenuRadix,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Calendar,
  Flag,
  Hourglass,
  Bell,
  BellRing,
} from "lucide-react";
import {
  formatDate,
  isOverdue,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
} from "@/lib/format";
import { resolveStatusDisplay } from "@/lib/statusDisplay";
import { useTaskStatusMap, useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { resolveProjectColor, INBOX_COLOR } from "@/lib/projectColors";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";
import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useReminder } from "@/hooks/useReminder";
import { useUpdateTask, useSetTaskStatus } from "@/hooks/useTasks";
import { useTags } from "@/hooks/useTags";
import { useStartFocus, useStopFocus, useFocusStats } from "@/hooks/useFocus";
import { sendFloatingBallState } from "@/lib/floatingBall";
import { ReminderDialog } from "@/components/features/tasks/ReminderDialog";
import { TaskContextMenu } from "@/components/features/tasks/TaskContextMenu";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";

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
  // v2.6.20：从 task_statuses 字典拉取
  const statusMap = useTaskStatusMap();
  const statusOptions = useTaskStatusOptions();
  const disp = resolveStatusDisplay(task.status, statusMap, "todo");
  // 状态类型决定是否"灰显"（completed / cancelled）
  const isDone = disp.kind === "completed";
  const isCancelled = disp.kind === "cancelled";
  const dimmed = isDone || isCancelled;

  // 提醒
  const [reminderOpen, setReminderOpen] = useState(false);
  const { data: reminder } = useReminder(task.id);
  const hasReminder = !!reminder;

  // 更新 / 状态
  const updateTask = useUpdateTask();
  const setStatus = useSetTaskStatus();

  // 自由计时
  const { data: stats } = useFocusStats();
  const startFocus = useStartFocus();
  const stopFocus = useStopFocus();

  // v2.6.20 修复：项目色点 = 真实项目色（project.color），不再硬编码 bg-primary
  const project = task.project_id ? projects.find((p) => p.id === task.project_id) : null;
  const projectColor = project?.color
    ? resolveProjectColor(project.color)
    : task.inbox
    ? INBOX_COLOR
    : "#5B5BD6";

  // v2.6.23 T-1077.2：标签数据（用于卡片内显示 TagBadgeList）
  const { data: tags = [] } = useTags();
  // 点击标签 → 跳转到 /tasks?tag=<id>
  const navigate = useNavigate();

  /** 启动自由计时 */
  const handleStartFree = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    const current = stats?.current_session ?? null;
    try {
      if (current && current.task_id !== task.id) {
        try {
          await stopFocus.mutateAsync({
            id: current.id,
            interrupted: true,
            interrupt_reason: "switch_task",
          });
        } catch { /* 忽略 */ }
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

  const handlePriorityChange = useCallback((priority: number) => {
    updateTask.mutate({ id: task.id, input: { priority } });
  }, [task.id, updateTask]);

  const handleStatusChange = useCallback((status: string) => {
    setStatus.mutate({ id: task.id, status });
  }, [task.id, setStatus]);

  /** 置顶回调：切换 is_favorite（T-1058 — 后端排序保证真生效） */
  const handlePin = useCallback(() => {
    updateTask.mutate({ id: task.id, input: { is_favorite: !task.is_favorite } });
  }, [task.id, task.is_favorite, updateTask]);

  return (
    <>
    <TaskContextMenu
      task={task}
      projects={projects}
      onEdit={onEdit}
      onPin={handlePin}
      onMove={onMove}
      onDelete={onDelete}
    >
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
            {/* 状态徽章：v2.6.20 用动态 color / icon / label
                v2.6.23 T-1078：文字色改为深色 #111827（之前 color: disp.color 在浅色状态上完全看不清） */}
            <span
              className="inline-flex items-center gap-0.5 rounded-sm px-1 py-0.5 font-medium"
              style={{ background: `${disp.color}26`, color: "#111827" }}
              title={`状态: ${disp.label}`}
              data-testid="task-status-badge"
            >
              {disp.emoji ? (
                <span className="text-xs leading-none">{disp.emoji}</span>
              ) : (
                <disp.Icon className="h-2.5 w-2.5" />
              )}
              {disp.label}
            </span>
            {projectName && (
              <span className="flex items-center gap-1">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: projectColor }}
                  data-testid="task-item-project-dot"
                />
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
            {/* v2.6.23 T-1077.2：标签徽章列表（点击跳转到标签筛选） */}
            <TagBadgeList
              tagIds={task.tag_ids}
              tags={tags}
              maxVisible={2}
              onTagClick={(tag) => navigate(`/tasks?tag=${tag.id}`)}
              size="sm"
            />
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
          <DropdownMenuRadix>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 opacity-0 group-hover:opacity-100"
                title={`优先级: ${PRIORITY_LABELS[task.priority]}`}
                data-testid="priority-btn"
              >
                <Flag
                  className="h-4 w-4"
                  style={{ color: PRIORITY_COLORS[task.priority] }}
                />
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
          </DropdownMenuRadix>
        </div>

        {/* 状态下拉：v2.6.20 动态选项 */}
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenuRadix>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 opacity-0 group-hover:opacity-100"
                title={`状态: ${disp.label}`}
                data-testid="status-btn"
              >
                {disp.emoji ? (
                  <span className="text-sm leading-none">{disp.emoji}</span>
                ) : (
                  <disp.Icon className="h-4 w-4" style={{ color: disp.color }} />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>设置状态</DropdownMenuLabel>
              {statusOptions.map((s) => (
                <DropdownMenuItem
                  key={s.value}
                  onSelect={() => handleStatusChange(s.value)}
                  className={cn(task.status === s.value && "font-medium")}
                >
                  {s.icon && !s.icon.startsWith("lucide:") ? (
                    <span className="mr-2 text-sm leading-none">{s.icon}</span>
                  ) : (
                    <span
                      className="mr-2 h-2.5 w-2.5 rounded-full"
                      style={{ background: s.color }}
                    />
                  )}
                  {s.label}
                  {task.status === s.value && " ✓"}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenuRadix>
        </div>
      </div>
    </TaskContextMenu>

    <ReminderDialog
      open={reminderOpen}
      onOpenChange={setReminderOpen}
      task={task}
    />
    </>
  );
}
