/**
 * KanbanView 组件
 *
 * 任务看板视图：4 列（待办 / 进行中 / 已完成 / 已取消）。
 * 每列内任务卡片紧凑显示（标题 + 优先级徽章 + 截止日期 + 所属项目）。
 *
 * 拖拽（v1.7.0）：卡片可拖到不同状态列，松手后调用 onMoveStatus 切换状态。
 * - onDragStart：把 task.id 写入 dataTransfer
 * - onDrop：读取 task.id，若目标列状态不同则触发 onMoveStatus
 *
 * 右键菜单（v2.6.11，T-1058 / T-1059）：卡片支持与列表页相同的「编辑 / 复制 / 置顶 /
 * 移动 / 删除」菜单。复用 `TaskContextMenu` 组件，不再自绘 hover 子菜单。
 *
 * 主题色（v2.1.0）：每列用对应状态色
 * - 列头（column header）：状态色实色背景 + 白字
 * - 列容器边框：状态色边框
 * - 卡片左边框：状态色 3px 竖条
 * - 颜色由 CSS 变量 --status-{key}-{bg/border} 驱动，浅色 / 深色自动适配
 */
import { useState } from "react";
import { Check, Inbox } from "lucide-react";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { PRIORITY_LABELS, formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { isOverdue, isToday } from "@/lib/format";
import { Empty } from "@/components/features/common/Empty";
import { TaskContextMenu } from "@/components/features/tasks/TaskContextMenu";
import { useUpdateTask } from "@/hooks/useTasks";
import { INBOX_COLOR } from "@/lib/projectColors";

type Status = "todo" | "doing" | "done" | "cancelled";

interface Props {
  tasks: Task[];
  projects: Project[];
  onComplete?: (taskId: string) => void;
  onEdit?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  onMove?: (taskId: string, projectId: string | null) => void;
  onOpenDetail?: (taskId: string) => void;
  /** 拖拽切换状态：参数为 (taskId, newStatus) */
  onMoveStatus?: (taskId: string, status: Status) => void;
}

interface Column {
  key: Status;
  label: string;
  match: (s: string) => boolean;
}

const COLUMNS: Column[] = [
  { key: "todo", label: "待办", match: (s) => s === "todo" },
  { key: "doing", label: "进行中", match: (s) => s === "doing" },
  { key: "done", label: "已完成", match: (s) => s === "done" },
  { key: "cancelled", label: "已取消", match: (s) => s === "cancelled" },
];

function bucketize(tasks: Task[]): Record<Status, Task[]> {
  const out: Record<Status, Task[]> = {
    todo: [],
    doing: [],
    done: [],
    cancelled: [],
  };
  for (const t of tasks) {
    const col = COLUMNS.find((c) => c.match(t.status));
    if (col) out[col.key].push(t);
  }
  return out;
}

export function KanbanView({
  tasks,
  projects,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  onMoveStatus,
}: Props) {
  // 当前拖拽中的任务 id（用于高亮可放置列）
  const [draggingId, setDraggingId] = useState<string | null>(null);
  // 当前拖拽悬停的列 key（用于高亮）
  const [dragOverCol, setDragOverCol] = useState<Status | null>(null);

  if (tasks.length === 0) {
    return <Empty title="没有任务" desc="在列表视图下创建新任务" icon={<Inbox className="h-8 w-8" />} />;
  }

  const buckets = bucketize(tasks);
  // projectId → Project 映射（O(1) 查询；T-1059）
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {COLUMNS.map((col) => (
        <KanbanColumn
          key={col.key}
          column={col}
          tasks={buckets[col.key]}
          projects={projects}
          projectMap={projectMap}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          onMove={onMove}
          onOpenDetail={onOpenDetail}
          onMoveStatus={onMoveStatus}
          draggingId={draggingId}
          setDraggingId={setDraggingId}
          isDragOver={dragOverCol === col.key}
          setDragOverCol={setDragOverCol}
        />
      ))}
    </div>
  );
}

interface ColumnProps {
  column: Column;
  tasks: Task[];
  projects: Project[];
  projectMap: Map<string, Project>;
  onComplete?: (taskId: string) => void;
  onEdit?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  onMove?: (taskId: string, projectId: string | null) => void;
  onOpenDetail?: (taskId: string) => void;
  onMoveStatus?: (taskId: string, status: Status) => void;
  draggingId: string | null;
  setDraggingId: (id: string | null) => void;
  isDragOver: boolean;
  setDragOverCol: (col: Status | null) => void;
}

function KanbanColumn({
  column,
  tasks,
  projects,
  projectMap,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  onMoveStatus,
  draggingId,
  setDraggingId,
  isDragOver,
  setDragOverCol,
}: ColumnProps) {
  // 列容器边框 / 背景使用 CSS 变量（v2.1.0 主题感知）
  return (
    <div
      data-testid={`kanban-col-${column.key}`}
      // 放置目标：整列都可接收 drop
      onDragOver={(e) => {
        if (!onMoveStatus) return;
        // 必须 preventDefault 才会触发 drop
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        setDragOverCol(column.key);
      }}
      onDragLeave={(e) => {
        // 仅当离开列容器本身时清空（避免子元素冒泡误清）
        if (e.currentTarget === e.target) setDragOverCol(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverCol(null);
        const tid = e.dataTransfer?.getData("text/plain") ?? "";
        if (tid && onMoveStatus) {
          onMoveStatus(tid, column.key);
        }
        setDraggingId(null);
      }}
      style={{
        // 列边框用对应状态色（v2.2.2：莫兰迪色系，15% 透明度）
        borderColor: `hsl(var(--status-${column.key}-border))`,
        background: `hsl(var(--status-${column.key}-bg) / 0.15)`,
      }}
      className={cn(
        "flex h-full flex-col rounded-lg border-2 transition-all",
        isDragOver && "ring-2 ring-offset-1 ring-offset-background"
      )}
    >
      <div
        // 列头：状态色实色 + 白字
        style={{
          background: `hsl(var(--status-${column.key}))`,
        }}
        className="flex items-center justify-between rounded-t-[6px] px-3 py-2 text-white"
      >
        <span className="text-sm font-semibold">{column.label}</span>
        <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-medium tabular-nums">
          {tasks.length}
        </span>
      </div>
      <div className="flex-1 space-y-2 p-2">
        {tasks.length === 0 ? (
          <div className="rounded border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
            暂无
          </div>
        ) : (
          tasks.map((t) => (
            <KanbanCard
              key={t.id}
              task={t}
              projectMap={projectMap}
              columnKey={column.key}
              onComplete={onComplete}
              onEdit={onEdit}
              onDelete={onDelete}
              onMove={onMove}
              onOpenDetail={onOpenDetail}
              draggable={!!onMoveStatus}
              isDragging={draggingId === t.id}
              onDragStart={() => setDraggingId(t.id)}
              onDragEnd={() => setDraggingId(null)}
            />
          ))
        )}
      </div>
    </div>
  );
}

interface CardProps {
  task: Task;
  projectMap: Map<string, Project>;
  columnKey: Status;
  onComplete?: (taskId: string) => void;
  onEdit?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  onMove?: (taskId: string, projectId: string | null) => void;
  onOpenDetail?: (taskId: string) => void;
  draggable: boolean;
  isDragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
}

function KanbanCard({
  task,
  projectMap,
  columnKey,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  draggable,
  isDragging,
  onDragStart,
  onDragEnd,
}: CardProps) {
  const overdue =
    task.status !== "done" && task.status !== "cancelled" && isOverdue(task.due_date);
  const today = isToday(task.due_date);
  const isDone = task.status === "done";
  const isCancelled = task.status === "cancelled";
  // 所属项目（v2.6.11，T-1059）：展示项目色点 + 名；收件箱显示「收件箱」
  // v2.6.17：收件箱用 INBOX_COLOR（米白色 rgb(244, 238, 225)）作为色点
  const project = task.project_id ? projectMap.get(task.project_id) : null;
  const projectName = project?.name ?? (task.inbox ? "收件箱" : "—");
  const projectColor = project?.color ?? (task.inbox ? INBOX_COLOR : "#5B5BD6");

  // 置顶（v2.6.11，T-1058）：复用 useUpdateTask 切换 is_favorite
  const updateTask = useUpdateTask();
  const handlePin = () => {
    updateTask.mutate({ id: task.id, input: { is_favorite: !task.is_favorite } });
  };

  return (
    <div
      data-testid={`kanban-card-${task.id}`}
      data-task-id={task.id}
      draggable={draggable}
      onDragStart={(e) => {
        // 把 task.id 写入 dataTransfer，供 drop 时读取
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", task.id);
        }
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "group relative cursor-pointer overflow-hidden rounded-md border border-border bg-card p-2 pl-3 shadow-sm transition-colors hover:bg-secondary",
        isDragging && "opacity-40"
      )}
    >
      {/* 拖拽手柄 + 卡片内容：包一层 TaskContextMenu 接右键菜单 */}
      <TaskContextMenu
        task={task}
        // 把当前可获取的 projects 转成数组传给菜单
        projects={Array.from(projectMap.values())}
        onEdit={() => onEdit?.(task.id)}
        onPin={handlePin}
        onMove={(projectId) => onMove?.(task.id, projectId)}
        onDelete={() => onDelete?.(task.id)}
      >
        <div
          onClick={() => onOpenDetail?.(task.id)}
          data-testid={`kanban-card-content-${task.id}`}
        >
          {/* 卡片左边框：状态色 3px 竖条（v2.1.0 主题感知） */}
          <div
            aria-hidden
            className="absolute left-0 top-0 h-full w-[3px]"
            style={{ background: `hsl(var(--status-${columnKey}))` }}
          />

          <div
            // v2.1.0 修复：长标题 / URL 截 2 行换行，不再 truncate 截断
            // v2.6.11（T-1059）：已完成 / 已取消 标题灰色 + line-through
            className={cn(
              "text-sm font-medium leading-snug break-words line-clamp-2",
              isDone && "text-muted-foreground line-through",
              isCancelled && "text-muted-foreground line-through opacity-70"
            )}
          >
            {task.title}
          </div>

          {/* 所属项目色点 + 名（v2.6.11，T-1059） */}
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

          <div className="mt-1 flex items-center justify-between gap-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium",
                  task.priority === 0 && "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
                  task.priority === 1 && "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
                  task.priority === 2 && "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
                  task.priority === 3 && "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                )}
              >
                {PRIORITY_LABELS[task.priority] ?? `P${task.priority}`}
              </span>
              {task.due_date && (
                <span
                  className={cn(
                    overdue && "font-semibold text-red-600",
                    today && !overdue && "font-semibold text-amber-600"
                  )}
                >
                  {formatDate(task.due_date)}
                </span>
              )}
            </div>
            {task.status !== "done" && task.status !== "cancelled" && onComplete && (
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
    </div>
  );
}
