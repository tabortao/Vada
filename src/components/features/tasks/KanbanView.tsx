/**
 * KanbanView 组件
 *
 * 任务看板视图（v2.6.20 T-1071 重构）：
 * - 列改为按 task_statuses 动态生成，按 kind 分组：
 *   - 进行中类（kind=active）→ 拖拽活跃列
 *   - 已完成类（kind=completed）→ 折叠在最右
 *   - 已取消类（kind=cancelled）→ 折叠在最右
 * - 每列：色边 + 实色 header + 卡片左边色条
 * - 拖拽：onMoveStatus(taskId, newStatusValue)
 *
 * 设计要点：
 * - 用 useTaskStatuses 拿字典；statusOptions 缺失时 fallback 到固定 4 列
 *   （兼容老版本未迁移 / 字典未加载场景）
 * - 列名 / 颜色 / 边框色 都用 task_statuses 里的字段
 */
import { useState, useMemo } from "react";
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
import {
  useTaskStatuses,
  useTaskStatusOptions,
  type TaskStatusOption,
} from "@/hooks/useTaskStatuses";
import { INBOX_COLOR, resolveProjectColor } from "@/lib/projectColors";
import type { TaskStatusKind } from "@/types/taskStatus";

interface Props {
  tasks: Task[];
  projects: Project[];
  onComplete?: (taskId: string) => void;
  onEdit?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
  onMove?: (taskId: string, projectId: string | null) => void;
  onOpenDetail?: (taskId: string) => void;
  /** 拖拽切换状态：参数为 (taskId, newStatus value) */
  onMoveStatus?: (taskId: string, status: string) => void;
}

interface Column {
  value: string;
  label: string;
  color: string;
  kind: TaskStatusKind | "unknown";
}

/**
 * 固定 4 列 fallback：用于 task_statuses 字典尚未加载 / 出错时
 * 保证看板视图仍然有兜底可显示。
 */
const FALLBACK_COLUMNS: Column[] = [
  { value: "short_term", label: "短期", color: "#64748B", kind: "active" },
  { value: "doing", label: "进行中", color: "#2563EB", kind: "active" },
  { value: "long_term", label: "长期", color: "#7C3AED", kind: "active" },
  { value: "done", label: "已完成", color: "#059669", kind: "completed" },
];

function buildColumns(options: TaskStatusOption[]): Column[] {
  if (options.length === 0) return FALLBACK_COLUMNS;
  return options.map((o) => ({
    value: o.value,
    label: o.label,
    color: o.color,
    kind: o.kind,
  }));
}

/** 调整 hex 颜色的明度（v2.6.20 主题色变量 fallback） */
function withAlpha(hex: string, alpha: number): string {
  // 支持 hex 形式
  if (hex.startsWith("#") && (hex.length === 4 || hex.length === 7)) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  // 其它（rgb / hsl）原样返回
  return hex;
}

/** 取更深一档的色作为 header 背景（基于 hex 调暗 25%） */
function darken(hex: string): string {
  if (hex.startsWith("#") && (hex.length === 4 || hex.length === 7)) {
    const r = Math.max(0, parseInt(hex.slice(1, 3), 16) - 40);
    const g = Math.max(0, parseInt(hex.slice(3, 5), 16) - 40);
    const b = Math.max(0, parseInt(hex.slice(5, 7), 16) - 40);
    return `rgb(${r}, ${g}, ${b})`;
  }
  return hex;
}

function bucketize(tasks: Task[], columns: Column[]): Record<string, Task[]> {
  const out: Record<string, Task[]> = {};
  for (const c of columns) out[c.value] = [];
  for (const t of tasks) {
    const col = columns.find((c) => c.value === t.status);
    const key = col ? col.value : columns[0]?.value ?? "_other";
    if (!out[key]) out[key] = [];
    out[key].push(t);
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
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  const { data: statuses = [] } = useTaskStatuses();
  const statusOptions = useTaskStatusOptions();
  const columns = useMemo(
    () => buildColumns(statusOptions),
    // statusOptions 已是排序后；statuses 用于在没有 options 时兜底
    [statusOptions, statuses],
  );

  if (tasks.length === 0 && columns.length > 0) {
    // 没任务但有列配置时也展示空列
    // 保持看板可拖入任务的语义
  }
  if (tasks.length === 0 && statusOptions.length === 0) {
    return (
      <Empty
        title="没有任务"
        desc="在列表视图下创建新任务"
        icon={<Inbox className="h-8 w-8" />}
      />
    );
  }

  const buckets = bucketize(tasks, columns);
  // projectId → Project 映射（O(1) 查询；T-1059）
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  return (
    <div
      className="grid gap-4"
      style={{
        gridTemplateColumns: `repeat(${columns.length}, minmax(220px, 1fr))`,
      }}
    >
      {columns.map((col) => (
        <KanbanColumn
          key={col.value}
          column={col}
          tasks={buckets[col.value] ?? []}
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
          isDragOver={dragOverCol === col.value}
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
  onMoveStatus?: (taskId: string, status: string) => void;
  draggingId: string | null;
  setDraggingId: (id: string | null) => void;
  isDragOver: boolean;
  setDragOverCol: (col: string | null) => void;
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
  return (
    <div
      data-testid={`kanban-col-${column.value}`}
      onDragOver={(e) => {
        if (!onMoveStatus) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        setDragOverCol(column.value);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOverCol(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverCol(null);
        const tid = e.dataTransfer?.getData("text/plain") ?? "";
        if (tid && onMoveStatus) {
          onMoveStatus(tid, column.value);
        }
        setDraggingId(null);
      }}
      style={{
        borderColor: withAlpha(column.color, 0.4),
        background: withAlpha(column.color, 0.12),
      }}
      className={cn(
        "flex h-full flex-col rounded-lg border-2 transition-all",
        isDragOver && "ring-2 ring-offset-1 ring-offset-background",
      )}
    >
      <div
        style={{ background: darken(column.color) }}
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
              columnValue={column.value}
              columnColor={column.color}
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
  columnValue: string;
  columnColor: string;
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
  columnColor,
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
  // v2.6.20 修复：用 statusMap.kind 决定"是否灰显"（之前硬编码 done/cancelled）
  const statusMap = useTaskStatuses();
  const statusKind = (() => {
    const s = (statusMap.data ?? []).find((it) => it.value === task.status);
    return s?.kind ?? "active";
  })();
  const isDone = statusKind === "completed";
  const isCancelled = statusKind === "cancelled";
  const isClosed = isDone || isCancelled;
  const overdue =
    !isClosed && isOverdue(task.due_date);
  const today = isToday(task.due_date);
  // 所属项目（v2.6.11，T-1059）：展示项目色点 + 名；收件箱显示「收件箱」
  // v2.6.17：收件箱用 INBOX_COLOR（米白色 rgb(244, 238, 225)）作为色点
  // v2.6.20 修复：用 project.color（真实项目色），不再硬编码 #5B5BD6
  const project = task.project_id ? projectMap.get(task.project_id) : null;
  const projectName = project?.name ?? (task.inbox ? "收件箱" : "—");
  const projectColor = project?.color
    ? resolveProjectColor(project.color)
    : task.inbox
    ? INBOX_COLOR
    : "#5B5BD6";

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
      <TaskContextMenu
        task={task}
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
          {/* 卡片左边框：列色 3px 竖条 */}
          <div
            aria-hidden
            className="absolute left-0 top-0 h-full w-[3px]"
            style={{ background: columnColor }}
          />

          <div
            className={cn(
              "text-sm font-medium leading-snug break-words line-clamp-2",
              isDone && "text-muted-foreground line-through",
              isCancelled && "text-muted-foreground line-through opacity-70"
            )}
          >
            {task.title}
          </div>

          {/* 所属项目色点 + 名（v2.6.11，T-1059；v2.6.20 用真实项目色） */}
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
    </div>
  );
}
