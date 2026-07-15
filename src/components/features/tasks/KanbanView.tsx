/**
 * KanbanView 组件
 *
 * 任务看板视图（v2.6.21 T-1072 全面重构）：
 * - 列改为按 task_statuses 动态生成
 *   - 标准 5 状态（进行中 / 短期 / 长期 / 已完成 / 已取消）固定显示
 *   - 自定义状态按 sort_order 追加在最后
 * - 每列：
 *   - 头部左侧显示状态 emoji 图标（用户可在状态管理中改）
 *   - 头部右侧任务数 badge
 *   - 整列点击头部可折叠/展开（v2.6.21 T-1072 新增，localStorage 持久化）
 *   - 列色边 + 卡片左边色条
 * - 超出容器宽度时支持横向滚动（v2.6.21 T-1072 新增）
 *   - 5 个标准列按 minmax(280px, 1fr) 平铺
 *   - 自定义列超过容器宽度时横向溢出
 * - 拖拽：onMoveStatus(taskId, newStatusValue)
 * - 筛选：filterStatus 传入时只显示该状态列（v2.6.21 T-1072 新增）
 *   - 当用户在「筛选」中选择某个状态时，看板视图自动仅显示该状态
 *
 * 设计要点：
 * - 用 useTaskStatuses 拿字典；statusOptions 缺失时 fallback 到固定 5 列
 *   （兼容老版本未迁移 / 字典未加载场景）
 * - 列名 / 颜色 / 边框色 / 图标 都用 task_statuses 里的字段
 * - 折叠状态用 localStorage key `tasks.kanban.collapsedStatuses` 持久化
 */
import { useState, useMemo, useEffect } from "react";
import { Check, Inbox, ChevronDown, ChevronRight } from "lucide-react";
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
import {
  buildStandardThenCustomOrder,
  STANDARD_STATUS_FALLBACK,
  type TaskStatusLite,
} from "@/lib/taskStatusOrder";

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
  /** v2.6.21 T-1072：筛选某状态后只显示该状态列 */
  filterStatus?: string | null;
}

interface Column extends TaskStatusLite {
  /** 是否是兜底 fallback（statusMap 缺失时） */
  isFallback: boolean;
}

/**
 * 固定 5 列 fallback：用于 task_statuses 字典尚未加载 / 出错时
 * 保证看板视图仍然有兜底可显示。
 *
 * v2.6.21（T-1072）：颜色升级为马卡龙色系（pastel）
 */
const FALLBACK_COLUMNS: Column[] = (
  Object.values(STANDARD_STATUS_FALLBACK) as Array<{
    value: string; label: string; icon: string; color: string; kind: "active" | "completed" | "cancelled"; sort_order: number;
  }>
).map((s) => ({
  id: `fallback_${s.value}`,
  value: s.value,
  label: s.label,
  icon: s.icon,
  color: s.color,
  kind: s.kind,
  sort_order: s.sort_order,
  is_system: true,
  created_at: "2026-07-15T00:00:00Z",
  isFallback: true,
}));

/** 折叠偏好 key（v2.6.21 T-1072） */
const STORAGE_KEY_COLLAPSED = "tasks.kanban.collapsedStatuses";

/** 解析折叠 Set（从 localStorage 读 JSON 数组） */
function readCollapsed(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(arr);
  } catch {
    return new Set();
  }
}

/** 写入折叠 Set */
function writeCollapsed(key: string, set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {
    // ignore（隐私模式 / 配额满）
  }
}

/** 切换某个 key 在折叠 Set 中 */
function toggleKey(set: Set<string>, key: string): Set<string> {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** 把 statusOptions 转为 Column[]，并按"标准 5 状态 + 自定义"顺序排 */
function buildColumns(options: TaskStatusOption[]): Column[] {
  if (options.length === 0) return FALLBACK_COLUMNS;
  return buildStandardThenCustomOrder(
    options.map((o) => ({
      id: o.value,
      value: o.value,
      label: o.label,
      icon: o.icon ?? "",
      color: o.color,
      kind: o.kind,
      sort_order: o.sort_order,
      is_system: o.is_system,
      created_at: "2026-07-15T00:00:00Z",
    })),
  ).map((s) => ({ ...s, isFallback: false }));
}

/** 调整 hex 颜色的明度（v2.6.20 主题色变量 fallback） */
function withAlpha(hex: string, alpha: number): string {
  if (hex.startsWith("#") && (hex.length === 4 || hex.length === 7)) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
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
    // 任务 status 必须在当前 columns 中存在对应列（不在时归入第一个可见列兜底）
    // v2.6.21 T-1072：兜底逻辑保留兼容未知状态（脏数据），但 Tasks.tsx 已经在
    // extra.status 筛选时把不匹配的任务过滤掉了，这里按 status 严格归类。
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
  filterStatus,
}: Props) {
  // 当前拖拽中的任务 id（用于高亮可放置列）
  const [draggingId, setDraggingId] = useState<string | null>(null);
  // 当前拖拽悬停的列 key（用于高亮）
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  // v2.6.21：列折叠状态（按 status value 持久化）
  const [collapsedCols, setCollapsedCols] = useState<Set<string>>(
    () => readCollapsed(STORAGE_KEY_COLLAPSED),
  );

  useEffect(() => {
    writeCollapsed(STORAGE_KEY_COLLAPSED, collapsedCols);
  }, [collapsedCols]);

  const { data: statuses = [] } = useTaskStatuses();
  const statusOptions = useTaskStatusOptions();
  const allColumns = useMemo(
    () => buildColumns(statusOptions),
    // statusOptions 已是排序后；statuses 用于在没有 options 时兜底
    [statusOptions, statuses],
  );

  // v2.6.21 T-1072：根据 filterStatus 过滤列（筛选某状态时只显示该列）
  const visibleColumns = useMemo(() => {
    if (filterStatus) {
      return allColumns.filter((c) => c.value === filterStatus);
    }
    return allColumns;
  }, [allColumns, filterStatus]);

  // v2.6.21 T-1072：筛选单状态时，tasks 已经在 Tasks.tsx 走 filterByExtra 过滤过；
  // 这里再次按 filterStatus 严格过滤一遍（防 prop 误用导致跨列任务被兜底到第一列）。
  const visibleTasks = useMemo(() => {
    if (filterStatus) {
      return tasks.filter((t) => t.status === filterStatus);
    }
    return tasks;
  }, [tasks, filterStatus]);

  if (tasks.length === 0 && visibleColumns.length > 0) {
    // 没任务但有列配置时也展示空列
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

  const buckets = bucketize(visibleTasks, visibleColumns);
  // projectId → Project 映射（O(1) 查询；T-1059）
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  // 筛选单列时宽度自适应
  const isFiltered = !!filterStatus;
  return (
    <div
      className={cn(
        "flex gap-4 overflow-x-auto pb-2",
        isFiltered ? "justify-start" : "min-w-full",
      )}
      style={
        isFiltered
          ? undefined
          : {
              // 5+ 个标准列时平铺；超出容器宽度时横向滚动
              minWidth: `${visibleColumns.length * 280}px`,
            }
      }
      data-testid="kanban-view"
    >
      {visibleColumns.map((col) => (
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
          isCollapsed={collapsedCols.has(col.value)}
          onToggleCollapse={() =>
            setCollapsedCols((s) => toggleKey(s, col.value))
          }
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
  /** v2.6.21 T-1072：是否折叠 */
  isCollapsed: boolean;
  /** v2.6.21 T-1072：切换折叠 */
  onToggleCollapse: () => void;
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
  isCollapsed,
  onToggleCollapse,
}: ColumnProps) {
  // 状态图标（v2.6.21 T-1072）：用户可在状态管理中自定义 emoji
  const statusIcon = column.icon;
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
        minWidth: 260,
        maxWidth: 320,
        flex: "1 1 280px",
      }}
      className={cn(
        "flex flex-col rounded-lg border-2 transition-all",
        isDragOver && "ring-2 ring-offset-1 ring-offset-background",
      )}
    >
      {/* v2.6.21 T-1072：可点击头部（折叠/展开整个列） */}
      <button
        type="button"
        onClick={onToggleCollapse}
        data-testid={`kanban-col-header-${column.value}`}
        aria-expanded={!isCollapsed}
        aria-label={isCollapsed ? `展开 ${column.label}` : `折叠 ${column.label}`}
        style={{ background: darken(column.color) }}
        className="flex w-full items-center justify-between rounded-t-[6px] px-3 py-2 text-left text-white"
      >
        <span className="flex items-center gap-1.5">
          {/* v2.6.21 T-1072：折叠/展开 chevron */}
          {isCollapsed ? (
            <ChevronRight className="h-3.5 w-3.5 text-white/80" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-white/80" />
          )}
          {/* v2.6.21 T-1072：状态 emoji 图标（用户自定义） */}
          {statusIcon && !statusIcon.startsWith("lucide:") ? (
            <span
              className="text-sm leading-none"
              aria-hidden
              data-testid={`kanban-col-icon-${column.value}`}
            >
              {statusIcon}
            </span>
          ) : null}
          <span className="text-sm font-semibold">{column.label}</span>
        </span>
        <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-medium tabular-nums">
          {tasks.length}
        </span>
      </button>
      {/* v2.6.21 T-1072：折叠时不渲染卡片区（只显示头部计数） */}
      {!isCollapsed && (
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
      )}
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
        isDragging && "opacity-40",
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
              isCancelled && "text-muted-foreground line-through opacity-70",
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
    </div>
  );
}
