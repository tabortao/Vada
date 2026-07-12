import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  Flag,
  Trash2,
  Bell,
  BellRing,
  Hourglass,
  Pencil,
  Copy,
  Pin,
  ArrowRightLeft,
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
import { useState, useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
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

/** 右键菜单项 */
interface CtxMenuItem {
  label: string;
  icon: React.ReactNode;
  action: () => void;
  danger?: boolean;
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
  const dimmed = isDone || isCancelled;
  const statusColor = TASK_STATUS_COLORS[task.status] ?? TASK_STATUS_COLORS.todo;
  const StatusIcon = TASK_STATUS_ICONS[task.status] ?? TASK_STATUS_ICONS.todo;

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

  // 右键菜单
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [moveHover, setMoveHover] = useState(false);
  const ctxRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭右键菜单
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => {
      setCtxMenu(null);
    };
    // 延迟绑定，避免右键的 click 事件立即关闭菜单
    const timer = setTimeout(() => {
      document.addEventListener("click", close);
      document.addEventListener("contextmenu", close);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", close);
      document.removeEventListener("contextmenu", close);
    };
  }, [ctxMenu]);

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

  /** 右键菜单 */
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY });
  }, []);

  /** 复制任务名称和描述到剪贴板 */
  const handleCopy = useCallback(async () => {
    const text = [task.title, task.description].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("已复制到剪贴板");
    } catch {
      // 降级：fallback 到 execCommand
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      toast.success("已复制到剪贴板");
    }
    setCtxMenu(null);
  }, [task.title, task.description]);

  /** 置顶（设为收藏） */
  const handlePin = useCallback(() => {
    updateTask.mutate({ id: task.id, input: { is_favorite: !task.is_favorite } });
    setCtxMenu(null);
  }, [task.id, task.is_favorite, updateTask]);

  /** 点击移动目标 */
  const handleMoveTo = useCallback((projectId: string | null) => {
    onMove(projectId);
    setCtxMenu(null);
  }, [onMove]);

  // 右键菜单项
  const ctxItems: CtxMenuItem[] = [
    {
      label: "编辑",
      icon: <Pencil className="h-4 w-4" />,
      action: () => { onEdit(); setCtxMenu(null); },
    },
    {
      label: "复制",
      icon: <Copy className="h-4 w-4" />,
      action: handleCopy,
    },
    {
      label: task.is_favorite ? "取消置顶" : "置顶",
      icon: <Pin className="h-4 w-4" />,
      action: handlePin,
    },
    {
      label: "移动",
      icon: <ArrowRightLeft className="h-4 w-4" />,
      action: () => {}, // 由 hover 触发右侧子菜单
    },
    {
      label: "删除",
      icon: <Trash2 className="h-4 w-4" />,
      action: () => { onDelete(); setCtxMenu(null); },
      danger: true,
    },
  ];

  /** 移动目标列表 */
  const moveTargets = [
    { label: "📥 收件箱", action: () => handleMoveTo(null) },
    ...projects.map((p) => ({
      label: p.name,
      action: () => handleMoveTo(p.id),
    })),
  ];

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
      onContextMenu={handleContextMenu}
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
    </div>

    <ReminderDialog
      open={reminderOpen}
      onOpenChange={setReminderOpen}
      task={task}
    />

    {/* 右键菜单（Portal 到 body） */}
    {ctxMenu &&
      createPortal(
        <div
          ref={ctxRef}
          className="fixed z-[100] min-w-[160px] rounded-lg border border-border bg-card p-1 shadow-xl"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          data-testid="task-context-menu"
        >
          {ctxItems.map((item) => {
            const isMove = item.label === "移动";
            return (
              <button
                key={item.label}
                className={cn(
                  "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-secondary",
                  item.danger && "text-destructive hover:bg-destructive/10"
                )}
                onClick={isMove ? undefined : item.action}
                onMouseEnter={isMove ? () => setMoveHover(true) : undefined}
                onMouseLeave={isMove ? () => setMoveHover(false) : undefined}
              >
                {item.icon}
                <span>{item.label}</span>
                {isMove && <span className="ml-auto text-xs">▶</span>}
              </button>
            );
          })}

          {/* 移动：右侧弹出子菜单 */}
          {moveHover && (
            <div
              className="fixed z-[101] min-w-[140px] rounded-lg border border-border bg-card p-1 shadow-xl"
              style={{
                left: (ctxMenu.x + 168),
                top: ctxMenu.y + 3 * 32, // 第 4 项（编辑/复制/置顶/移动）
              }}
              data-testid="task-move-submenu"
              onMouseEnter={() => setMoveHover(true)}
              onMouseLeave={() => setMoveHover(false)}
            >
              {moveTargets.map((t) => (
                <button
                  key={t.label}
                  className="flex w-full items-center rounded-sm px-2 py-1.5 text-sm hover:bg-secondary"
                  onClick={t.action}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>,
        document.body
      )}
    </>
  );
}