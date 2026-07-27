/**
 * KanbanCard 组件（v2.14.0 / T-3052 拆出独立文件）
 *
 * 看板卡片。
 *
 * 历史：
 * - 原内联在 [KanbanView.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanView.tsx) 内
 *   （v2.6.21 T-1072 引入）
 * - v2.14.0 T-3052：从 KanbanView.tsx 拆出（KanbanView 775 行 → 拆后 730 行 +
 *   本文件 ~200 行），符合 CLAUDE.md 原则 4「单文件 ≤ 500 行」
 * - v2.14.0 T-3051：4 个新 handler 全部在本组件内部实现（handler 下沉到叶子节点）
 *   - 「提醒」→ 内部 ReminderDialog（useState 局部管理 open）
 *   - 「优先级」/「标签」→ useUpdateTask 立即更新
 *   - 「开始专注」→ useTaskActions.startFocus 复用 FocusLauncher 流程
 *
 * v2.21.0：拖拽改用 @dnd-kit/useSortable（替换 HTML5 原生拖拽）
 * - 整卡可拖（listeners 挂在根 div），PointerSensor distance=5 避免误触点击
 * - 同列内拖拽 → sort_order 重排（由 KanbanView 的 DndContext onDragEnd 处理）
 * - 跨列拖拽 → 改变 status（由 KanbanView 的 DndContext onDragEnd 处理）
 * - isDragging 由 useSortable 提供（不再由 props 传入）
 *
 * 设计：
 * - 与 TaskItem 行为对齐：右键菜单 + 4 个新功能子菜单
 * - 完成按钮：内联 Check 图标（v2.6.21）；completed / cancelled 状态时不显示
 */
import { useState, useCallback } from "react";
import { Bell, Check, Tag as TagIcon } from "lucide-react";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { PRIORITY_LABELS, formatDate, formatReminderTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { isOverdue, isToday } from "@/lib/format";
import { TaskContextMenu } from "@/components/features/tasks/TaskContextMenu";
import { ReminderDialog } from "@/components/features/tasks/ReminderDialog";
import { useUpdateTask } from "@/hooks/useTasks";
import { useTags } from "@/hooks/useTags";
import { useReminder } from "@/hooks/useReminder";
import { useTaskActions } from "@/hooks/useTaskActions";
import { useTaskStatuses } from "@/hooks/useTaskStatuses";
import { INBOX_COLOR, resolveProjectColor } from "@/lib/projectColors";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
import { useNavigate } from "react-router-dom";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface KanbanCardProps {
  task: Task;
  projectMap: Map<string, Project>;
  columnColor: string;
  onComplete?: (taskId: string) => void;
  onEdit?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  onMove?: (taskId: string, projectId: string | null) => void;
  onOpenDetail?: (taskId: string) => void;
  /** 是否可拖拽（onMoveStatus 存在时为 true） */
  draggable: boolean;
}

/**
 * 单个任务卡片（v2.14.0 T-3052 拆出）
 */
export function KanbanCard({
  task,
  projectMap,
  columnColor,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  draggable,
}: KanbanCardProps) {
  // v2.6.21：状态 kind 判定
  const statusMap = useTaskStatuses();
  const statusKind = (() => {
    const s = (statusMap.data ?? []).find((it) => it.value === task.status);
    return s?.kind ?? "active";
  })();
  const isDone = statusKind === "completed";
  const isCancelled = statusKind === "cancelled";
  const isClosed = isDone || isCancelled;
  const overdue = !isClosed && isOverdue(task.due_date);
  const today = isToday(task.due_date);
  const project = task.project_id ? projectMap.get(task.project_id) : null;
  const projectName = project?.name ?? (task.inbox ? "收件箱" : "—");
  const projectColor = project?.color
    ? resolveProjectColor(project.color)
    : task.inbox
    ? INBOX_COLOR
    : "#5B5BD6";

  const updateTask = useUpdateTask();
  const handlePin = () => {
    updateTask.mutate({ id: task.id, input: { is_favorite: !task.is_favorite } });
  };

  // v2.6.23 T-1077.3：标签数据 + 跳转
  const { data: tags = [] } = useTags();
  const navigate = useNavigate();

  // v2.14.0 T-3051：4 个新 handler + 公共 hook
  const { startFocus } = useTaskActions();
  // v2.14.0 T-3051：ReminderDialog 状态（局部 useState）
  const [reminderOpen, setReminderOpen] = useState(false);
  // v2.15.0 T-3062：查询任务提醒（用于显示闹钟图标）
  const { data: reminder } = useReminder(task.id);

  // v2.21.0：@dnd-kit 拖拽排序（替换 HTML5 原生拖拽）
  // - disabled 控制是否可拖（draggable=false 时禁用，但 hook 仍需顶层调用）
  // - DndContext + SortableContext 由 KanbanView 包裹
  // - 整卡可拖：listeners 挂在根 div（PointerSensor distance=5 避免误触点击）
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging,
  } = useSortable({ id: task.id, disabled: !draggable });

  /** v2.14.0 T-3051：设置优先级 */
  const handleSetPriority = useCallback(
    (priority: number) => {
      updateTask.mutate({ id: task.id, input: { priority } });
    },
    [task.id, updateTask],
  );

  /** v2.14.0 T-3051：设置标签（覆盖式） */
  const handleSetTags = useCallback(
    (tagIds: string[]) => {
      updateTask.mutate({ id: task.id, input: { tag_ids: tagIds } });
    },
    [task.id, updateTask],
  );

  /** v2.14.0 T-3051：打开 ReminderDialog */
  const handleSetReminder = useCallback(() => {
    setReminderOpen(true);
  }, []);

  /** v2.14.0 T-3051：启动专注 */
  const handleStartFocus = useCallback(
    (mode: "pomodoro" | "free") => {
      void startFocus(task, mode);
    },
    [task, startFocus],
  );

  return (
    <div
      ref={setNodeRef}
      data-testid={`kanban-card-${task.id}`}
      data-task-id={task.id}
      className={cn(
        "group relative overflow-hidden rounded-md border border-border bg-card p-2 pl-3 shadow-sm transition-colors hover:bg-secondary",
        // v2.21.0：cursor-grab 仅在 draggable=true 时显示（onMoveStatus 未传时不可拖拽）
        draggable && "cursor-grab active:cursor-grabbing",
        isSortableDragging && "opacity-40",
      )}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      {...attributes}
      {...listeners}
    >
      <TaskContextMenu
        task={task}
        projects={Array.from(projectMap.values())}
        tags={tags}
        onEdit={() => onEdit?.(task.id)}
        onPin={handlePin}
        onMove={(projectId) => onMove?.(task.id, projectId)}
        onDelete={() => onDelete?.(task.id)}
        onSetReminder={handleSetReminder}
        onSetPriority={handleSetPriority}
        onSetTags={handleSetTags}
        onStartFocus={handleStartFocus}
      >
        <div
          onClick={() => onOpenDetail?.(task.id)}
          data-testid={`kanban-card-content-${task.id}`}
        >
          {/* v2.6.21 T-1072：卡片左边色条 3px（基于列色） */}
          <div
            aria-hidden
            className="absolute left-0 top-0 h-full w-[3px]"
            style={{ background: columnColor }}
          />

          <div
            className={cn(
              "text-sm font-medium leading-snug break-words line-clamp-2",
              isDone && "text-muted-foreground line-through",
              isCancelled && "text-muted-foreground line-through opacity-70",
            )}
          >
            {task.title}
          </div>

          {/* v2.6.11 T-1059：所属项目色点 + 名；v2.6.20 用真实项目色 */}
          <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
            <span
              className="h-1.5 w-1.5 flex-shrink-0 rounded-full"
              style={{ backgroundColor: projectColor }}
              data-testid={`kanban-card-project-dot-${task.id}`}
            />
            <span
              className="truncate"
              title={projectName}
              data-testid={`kanban-card-project-${task.id}`}
            >
              {projectName}
            </span>
          </div>

          {/* v2.6.23 T-1077.3：标签徽章列表（项目名行下方） */}
          <div className="mt-1">
            <TagBadgeList
              tagIds={task.tag_ids}
              tags={tags}
              maxVisible={2}
              onTagClick={(tag) => navigate(`/tasks?tag=${tag.id}`)}
              size="sm"
            />
          </div>

          {/* v2.15.0 T-3062：闹钟图标（任务有提醒时显示；点击打开 ReminderDialog）
              v2.16.0 T-3063：当天提醒仅显示 HH:mm，非当天显示 MM-DD HH:mm */}
          {reminder && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setReminderOpen(true);
              }}
              className="mt-1 inline-flex items-center gap-0.5 rounded-sm px-1 text-amber-600 transition-colors hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-950/30"
              title={`提醒：${formatDate(reminder.remind_at)}`}
              data-testid={`kanban-card-reminder-${task.id}`}
              aria-label="查看/修改提醒"
            >
              <Bell className="h-3 w-3 fill-current" />
              <span className="text-[10px] font-medium">
                {formatReminderTime(reminder.remind_at)}
              </span>
            </button>
          )}

          <div className="mt-1 flex items-center justify-between gap-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium",
                  task.priority === 0 && "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
                  task.priority === 1 && "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
                  task.priority === 2 && "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
                  task.priority === 3 && "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
                )}
              >
                {PRIORITY_LABELS[task.priority] ?? `P${task.priority}`}
              </span>
              {task.due_date && (
                <span
                  className={cn(
                    overdue && "font-semibold text-red-600",
                    today && !overdue && "font-semibold text-amber-600",
                  )}
                >
                  {formatDate(task.due_date)}
                </span>
              )}
            </div>
            {!isClosed && onComplete && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  onComplete(task.id);
                }}
                aria-label={`完成 ${task.title}`}
              >
                <Check className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>
      </TaskContextMenu>

      {/* v2.14.0 T-3051：ReminderDialog 局部渲染 */}
      <ReminderDialog
        open={reminderOpen}
        onOpenChange={setReminderOpen}
        task={task}
      />
    </div>
  );
}
