/**
 * TaskItem 任务行组件
 *
 * v2.6.20（T-1071）：状态从硬编码 TASK_STATUS_LABELS / COLORS / ICONS 改为
 * 从 task_statuses 字典动态拉取，label / color / icon 用户可改。
 *
 * v2.10.0（T-2043）：移除 4 个 hover 图标（自由计时 / 提醒 / 优先级下拉 / 状态下拉）
 * - 解决任务名称与下方按钮视觉重叠
 * - 自由计时、提醒、优先级、状态的修改入口迁移到：
 *   - 右键菜单（TaskContextMenu）的「编辑」进入 TaskDetailPanel
 *   - 任务详情面板（TaskDetailPanel）里有完整的状态/优先级/提醒/计时功能
 *
 * v2.14.0（T-3051）：恢复 4 个 hover 图标的修改入口，但改为**右键菜单子菜单**形式：
 * - 「提醒」→ 内部 ReminderDialog（useState 局部管理 open 状态）
 * - 「优先级 ▸」→ useUpdateTask 立即更新
 * - 「标签 ▸」→ useUpdateTask 立即更新（覆盖式 tag_ids）
 * - 「开始专注 ▸」→ useTaskActions.startFocus 复用 FocusLauncher 流程
 * - handler 全部下沉到 TaskItem 内部 → 0 prop drilling
 *
 * - 状态色点 / 徽章：从 statusMap 查 → fallback 字典
 * - 项目色点（v2.6.20 修复）：用 project.color（如果传入）或 INBOX_COLOR
 *   而不是固定的 `bg-primary`
 *
 * v2.20.0：拖拽排序（@dnd-kit，学习滴答清单）
 * - `draggable` prop 控制是否启用拖拽（Tasks.tsx 列表视图传 true）
 * - 拖拽手柄（GripVertical）位于优先级色条左侧，hover 时显示
 * - 用户原话："拖拽不需要切换模式，直接拖拽任务左侧就可以拖拽排序"
 * - 仅同分组内拖拽（DndContext 由 Tasks.tsx 在每个 project group 内包裹）
 */
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Bell,
  Calendar,
  Flag,
  GripVertical,
  Pin,
} from "lucide-react";
import {
  formatDate,
  formatReminderTime,
  isOverdue,
  PRIORITY_LABELS,
} from "@/lib/format";
import { resolveStatusDisplay } from "@/lib/statusDisplay";
import { useTaskStatusMap, useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { resolveProjectColor, INBOX_COLOR } from "@/lib/projectColors";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";
import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUpdateTask, useSetTaskStatus } from "@/hooks/useTasks";
import { useTags } from "@/hooks/useTags";
import { useReminder } from "@/hooks/useReminder";
import { useTaskActions } from "@/hooks/useTaskActions";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
import { TaskContextMenu } from "@/components/features/tasks/TaskContextMenu";
import { ReminderDialog } from "@/components/features/tasks/ReminderDialog";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface Props {
  task: Task;
  projectName?: string;
  onComplete: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (projectId: string | null) => void;
  onOpenDetail?: (taskId: string) => void;
  projects: Project[];
  /** v2.20.0：是否启用拖拽排序（Tasks.tsx 列表视图传 true；默认 false 向后兼容） */
  draggable?: boolean;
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
  draggable = false,
}: Props) {
  // v2.6.20：从 task_statuses 字典拉取
  const statusMap = useTaskStatusMap();
  const disp = resolveStatusDisplay(task.status, statusMap, "todo");
  // 状态类型决定是否"灰显"（completed / cancelled）
  const isDone = disp.kind === "completed";
  const isCancelled = disp.kind === "cancelled";
  const dimmed = isDone || isCancelled;

  // 更新（用于「置顶」/is_favorite 与 v2.14.0 新增的「改优先级/改标签」）
  const updateTask = useUpdateTask();
  // v2.19.0：状态下拉（右键菜单「状态 ▸」子菜单使用）
  const setStatusMutation = useSetTaskStatus();
  const statusOptions = useTaskStatusOptions();

  // v2.6.20 修复：项目色点 = 真实项目色（project.color），不再硬编码 bg-primary
  const project = task.project_id ? projects.find((p) => p.id === task.project_id) : null;
  const projectColor = project?.color
    ? resolveProjectColor(project.color)
    : task.inbox
    ? INBOX_COLOR
    : "#5B5BD6";

  // v2.6.23 T-1077.2：标签数据（用于卡片内显示 TagBadgeList + v2.14.0 右键菜单）
  const { data: tags = [] } = useTags();
  // 点击标签 → 跳转到 /tasks?tag=<id>
  const navigate = useNavigate();

  // v2.14.0 T-3051：4 个新 handler + 公共 hook
  const { startFocus } = useTaskActions();

  // v2.14.0 T-3051：ReminderDialog 状态（局部 useState，0 prop drilling）
  const [reminderOpen, setReminderOpen] = useState(false);

  // v2.15.0 T-3062：查询任务提醒（用于显示闹钟图标）
  const { data: reminder } = useReminder(task.id);

  // v2.20.0：拖拽排序（@dnd-kit/useSortable）
  // - disabled 控制是否可拖（draggable=false 时禁用，但 hook 仍需顶层调用）
  // - DndContext + SortableContext 由 Tasks.tsx 在每个 project group 内包裹
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, disabled: !draggable });

  /**
   * 置顶回调：切换 is_favorite
   *
   * v2.27.1 T-3101：UI 排序由前端 sortTasks 保证（is_favorite 优先分区）。
   * 历史注释"T-1058 — 后端排序保证真生效"为过时错误描述——后端 task_service::list
   * 仅按 sort_order + created_at 排序，从未处理 is_favorite；真正的置顶排序
   * 在前端 sort.ts 的 compareTasks 组合比较器中完成。
   */
  const handlePin = useCallback(() => {
    updateTask.mutate({ id: task.id, input: { is_favorite: !task.is_favorite } });
  }, [task.id, task.is_favorite, updateTask]);

  /** v2.14.0 T-3051：设置优先级（P0~P3） */
  const handleSetPriority = useCallback(
    (priority: number) => {
      updateTask.mutate({ id: task.id, input: { priority } });
    },
    [task.id, updateTask],
  );

  /** v2.14.0 T-3051：设置标签（覆盖式 tag_ids，由 TaskContextMenu 计算新数组） */
  const handleSetTags = useCallback(
    (tagIds: string[]) => {
      updateTask.mutate({ id: task.id, input: { tag_ids: tagIds } });
    },
    [task.id, updateTask],
  );

  /** v2.14.0 T-3051：打开 ReminderDialog（点击「提醒」菜单项触发） */
  const handleSetReminder = useCallback(() => {
    setReminderOpen(true);
  }, []);

  /** v2.14.0 T-3051：启动专注（番茄钟 / 自由计时），由 useTaskActions 封装完整流程 */
  const handleStartFocus = useCallback(
    (mode: "pomodoro" | "free") => {
      void startFocus(task, mode);
    },
    [task, startFocus],
  );

  /** v2.19.0：切换任务状态（右键菜单「状态 ▸」子菜单触发） */
  const handleSetStatus = useCallback(
    (status: string) => {
      setStatusMutation.mutate({ id: task.id, status });
    },
    [task.id, setStatusMutation],
  );

  return (
    <>
      <TaskContextMenu
        task={task}
        projects={projects}
        tags={tags}
        onEdit={onEdit}
        onPin={handlePin}
        onMove={onMove}
        onDelete={onDelete}
        onSetReminder={handleSetReminder}
        onSetPriority={handleSetPriority}
        onSetTags={handleSetTags}
        onStartFocus={handleStartFocus}
        statusOptions={statusOptions}
        onSetStatus={handleSetStatus}
      >
        <div
          ref={draggable ? setNodeRef : undefined}
          className={cn(
            // v2.22.0：gap-2 → gap-1，拖拽手柄与复选框更接近（用户原话"非常接近"）
            "group flex cursor-pointer items-center gap-1 rounded-md border border-transparent px-2 py-1.5 transition-colors hover:border-border hover:bg-secondary/40",
            dimmed && "opacity-70",
            isDragging && "opacity-50",
          )}
          style={
            draggable
              ? {
                  transform: CSS.Transform.toString(transform),
                  transition,
                }
              : undefined
          }
          onClick={() => onOpenDetail?.(task.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onOpenDetail?.(task.id);
          }}
          role="button"
          tabIndex={0}
          data-testid="task-item"
        >
          {/* v2.20.0：拖拽手柄（仅 draggable 时渲染；hover 显示；位于优先级色条左侧）
              - GripVertical 图标 + listeners 挂载拖拽事件
              - stopPropagation 避免触发任务详情打开
              - opacity-0 group-hover:opacity-100 实现 hover 显示 */}
          {draggable && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="flex h-8 w-3 flex-shrink-0 cursor-grab items-center justify-center text-muted-foreground/40 opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100 active:cursor-grabbing"
              data-testid={`task-drag-handle-${task.id}`}
              aria-label="拖拽排序"
              onClick={(e) => e.stopPropagation()}
            >
              <GripVertical className="h-3 w-3" />
            </button>
          )}

          {/* 优先级色条 */}
          <div
            className={cn("h-8 w-1 flex-shrink-0 rounded-sm", `priority-p${task.priority}-bar`)}
            title={PRIORITY_LABELS[task.priority]}
          />

          <div onClick={(e) => e.stopPropagation()}>
            <Checkbox checked={isDone} onCheckedChange={onComplete} />
          </div>

          {/* v2.22.0：ml-1 补偿 gap-1 缩小，保持复选框到标题的间距不变（仅拖拽手柄到复选框更近） */}
          <div className="ml-1 flex-1 min-w-0">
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
              {/* v2.15.0 T-3062：闹钟图标（任务有提醒时显示；点击打开 ReminderDialog 查看/修改）
                  v2.16.0 T-3063：当天提醒仅显示 HH:mm，非当天显示 MM-DD HH:mm */}
              {reminder && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReminderOpen(true);
                  }}
                  className="inline-flex items-center gap-0.5 rounded-sm px-1 py-0.5 text-amber-600 transition-colors hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-950/30"
                  title={`提醒：${formatDate(reminder.remind_at)}`}
                  data-testid="task-reminder-icon"
                  aria-label="查看/修改提醒"
                >
                  <Bell className="h-3 w-3 fill-current" />
                  <span className="text-[10px] font-medium">
                    {formatReminderTime(reminder.remind_at)}
                  </span>
                </button>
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

          {/* v2.28.4：置顶任务右侧显示 Pin 图标，方便用户识别哪些是置顶任务
              - is_favorite=true 时渲染旋转 -45° 的 Pin（图钉斜插感）
              - 琥珀色（amber-500）与"置顶"语义一致，hover 时加深
              - flex-shrink-0 保证标题 truncate 时图标不被挤压 */}
          {task.is_favorite && (
            <div
              className="ml-1 flex-shrink-0 text-amber-500"
              title="已置顶"
              data-testid="task-pinned-icon"
            >
              <Pin className="h-3.5 w-3.5 fill-current" />
            </div>
          )}
        </div>
      </TaskContextMenu>

      {/* v2.14.0 T-3051：ReminderDialog 局部渲染（open 状态 useState 管理） */}
      <ReminderDialog
        open={reminderOpen}
        onOpenChange={setReminderOpen}
        task={task}
      />
    </>
  );
}
