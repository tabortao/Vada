/**
 * KanbanView 组件
 *
 * 任务看板视图：
 * - v2.6.21（T-1072）：列改为按 task_statuses 动态生成（5 标准 + 自定义）
 *   - 每列显示状态 emoji 图标 + 任务数 badge + 整列可点击折叠
 *   - 列色边 + 卡片左边色条
 * - v2.6.22（T-1073）：
 *   - 默认窗口（<1500px）显示 4 列：进行中 / 短期 / 长期 / 已完成（已取消隐藏）
 *   - 全屏（≥1500px）显示 5 列：+ 已取消
 *   - 自定义状态列换行展示（flex-wrap）
 *   - 列头可拖动重排顺序（持久化到后端 sort_order）
 *   - 已完成右侧与项目边界需要有一定距离（最后一个列 mr-4）
 *   - 整体配色再升级为"淡淡"浅色系（饱和度 12-18% / 明度 92-95%）
 *   - 修复"点击折叠其他列跟着折叠"的 bug（用 setCollapsedCols 的函数式更新 + stopPropagation）
 *
 * 设计要点：
 * - 用 useTaskStatuses 拿字典；statusOptions 缺失时 fallback 到固定 5 列
 * - 折叠状态用 localStorage key `tasks.kanban.collapsedStatuses` 持久化
 * - 列顺序从后端 sort_order 拉取，本地拖动后调用 useReorderTaskStatuses 持久化
 */
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { Check, Inbox, ChevronDown, ChevronRight, GripVertical } from "lucide-react";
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
  useReorderTaskStatuses,
  type TaskStatusOption,
} from "@/hooks/useTaskStatuses";
import { INBOX_COLOR, resolveProjectColor } from "@/lib/projectColors";
import {
  buildStandardThenCustomOrder,
  STANDARD_STATUS_FALLBACK,
  type TaskStatusLite,
} from "@/lib/taskStatusOrder";
import { useTags } from "@/hooks/useTags";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
import { useNavigate } from "react-router-dom";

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
  /** v2.11.4 T-3011：AI 助理打开时隐藏「已完成」列（节省横向空间） */
  hideCompleted?: boolean;
}

interface Column extends TaskStatusLite {
  /** 是否是兜底 fallback（statusMap 缺失时） */
  isFallback: boolean;
}

/**
 * 固定 5 列 fallback：用于 task_statuses 字典尚未加载 / 出错时
 * 保证看板视图仍然有兜底可显示。
 *
 * v2.6.22（T-1073）：颜色升级为"淡淡"浅色系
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

/** v2.6.22 T-1073：宽度阈值。≥ 该值显示"已取消"列；< 该值隐藏。 */
const WIDTH_THRESHOLD_FOR_CANCELLED = 1500;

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

/**
 * v2.6.22 T-1073：取更深一档的色作为 header 背景。
 * 相比 v2.6.21 的 darken（-40），新版只调暗 18，配合"淡淡"色仍能保证白字可读。
 */
function darken(hex: string): string {
  if (hex.startsWith("#") && (hex.length === 4 || hex.length === 7)) {
    const r = Math.max(0, parseInt(hex.slice(1, 3), 16) - 18);
    const g = Math.max(0, parseInt(hex.slice(3, 5), 16) - 18);
    const b = Math.max(0, parseInt(hex.slice(5, 7), 16) - 18);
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
  hideCompleted = false,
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

  // v2.6.22 T-1073：容器宽度监听 → 决定是否显示"已取消"列
  // （默认窗口 1440px 隐藏；全屏 1920px 等显示）
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const el = containerRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 筛选模式下，强制显示"已取消"（避免筛选不可见状态时空看板）
  const showCancelled = filterStatus
    ? true
    : containerWidth >= WIDTH_THRESHOLD_FOR_CANCELLED;

  const { data: statuses = [] } = useTaskStatuses();
  const statusOptions = useTaskStatusOptions();
  const allColumns = useMemo(
    () => buildColumns(statusOptions),
    // statusOptions 已是排序后；statuses 用于在没有 options 时兜底
    [statusOptions, statuses],
  );

  // v2.6.22 T-1073：列顺序 = 后端 sort_order（已由 buildStandardThenCustomOrder 处理）
  // 用户在看板内拖动列头重排时，本地立即更新 + 同步到后端
  const [localOrder, setLocalOrder] = useState<string[]>([]);
  useEffect(() => {
    setLocalOrder(allColumns.map((c) => c.value));
  }, [allColumns]);

  // 根据 localOrder 重排 allColumns
  const orderedColumns = useMemo(() => {
    if (localOrder.length === 0) return allColumns;
    const map = new Map(allColumns.map((c) => [c.value, c]));
    const out: Column[] = [];
    for (const v of localOrder) {
      const c = map.get(v);
      if (c) {
        out.push(c);
        map.delete(v);
      }
    }
    // 新出现的 status 追加到末尾
    for (const c of map.values()) out.push(c);
    return out;
  }, [allColumns, localOrder]);

  const reorderMutation = useReorderTaskStatuses();
  const [dragColValue, setDragColValue] = useState<string | null>(null);
  const [dragOverColValue, setDragOverColValue] = useState<string | null>(null);

  const handleColumnDrop = useCallback(
    (targetValue: string) => {
      if (!dragColValue || dragColValue === targetValue) return;
      setLocalOrder((prev) => {
        const next = prev.filter((v) => v !== dragColValue);
        const idx = next.indexOf(targetValue);
        if (idx < 0) {
          next.push(dragColValue);
        } else {
          next.splice(idx, 0, dragColValue);
        }
        // 持久化到后端 sort_order
        const items = next
          .map((v, i) => {
            const col = allColumns.find((c) => c.value === v);
            // fallback 状态没有 id，跳过持久化
            if (!col || col.isFallback) return null;
            return { id: col.id, sort_order: i };
          })
          .filter((x): x is { id: string; sort_order: number } => x !== null);
        if (items.length > 0) {
          reorderMutation.mutate(items);
        }
        return next;
      });
      setDragColValue(null);
      setDragOverColValue(null);
    },
    [dragColValue, allColumns, reorderMutation],
  );

  // v2.6.22 T-1073：filterStatus 模式或宽度不足时，隐藏"已取消"列
  // v2.11.4 T-3011：AI 助理打开时，隐藏"已完成"列
  const visibleColumns = useMemo(() => {
    let cols = orderedColumns;
    if (filterStatus) {
      // 筛选模式：只显示该列
      cols = cols.filter((c) => c.value === filterStatus);
    } else {
      if (!showCancelled) {
        // 非全屏：隐藏"已取消"
        cols = cols.filter((c) => c.value !== "cancelled");
      }
      if (hideCompleted) {
        // v2.11.4 T-3011：AI 助理打开时：隐藏"已完成"列
        cols = cols.filter((c) => c.kind !== "completed");
      }
    }
    return cols;
  }, [orderedColumns, filterStatus, showCancelled, hideCompleted]);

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
      ref={containerRef}
      data-testid="kanban-view"
      // v2.6.22 T-1073：flex-wrap 让自定义列在第 5 列后换行（避免横向滚动到屏幕外）；
      // 最后一个列 mr-4 给"已完成"与项目边界留呼吸空间
      className={cn(
        "flex flex-wrap items-start gap-3 pb-2",
      )}
    >
      {visibleColumns.map((col, idx) => {
        const isLast = idx === visibleColumns.length - 1;
        return (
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
            // v2.6.22 T-1073：用函数式更新 + 捕获列 value，修复"点击短期其他列跟着折叠"bug
            onToggleCollapse={() => {
              setCollapsedCols((s) => toggleKey(s, col.value));
            }}
            // v2.6.22 T-1073：列头拖动重排
            dragColValue={dragColValue}
            setDragColValue={setDragColValue}
            dragOverColValue={dragOverColValue}
            setDragOverColValue={setDragOverColValue}
            onColumnDrop={handleColumnDrop}
            // v2.6.22 T-1073：最后一列右侧额外留空（与项目边界呼吸空间）
            isLast={isLast}
          />
        );
      })}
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
  /** v2.6.22 T-1073：列头拖动重排 */
  dragColValue: string | null;
  setDragColValue: (v: string | null) => void;
  dragOverColValue: string | null;
  setDragOverColValue: (v: string | null) => void;
  onColumnDrop: (targetValue: string) => void;
  /** v2.6.22 T-1073：是否为最后一列（右侧额外留空） */
  isLast: boolean;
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
  dragColValue,
  setDragColValue,
  dragOverColValue,
  setDragOverColValue,
  onColumnDrop,
  isLast,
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
        borderColor: withAlpha(column.color, 0.3),
        background: withAlpha(column.color, 0.08),
        minWidth: 240,
        maxWidth: 320,
        flex: "1 1 240px",
        // v2.6.22 T-1073：最后一列右侧额外 16px 留空
        marginRight: isLast ? 16 : 0,
      }}
      className={cn(
        "flex flex-col rounded-lg border transition-all",
        isDragOver && "ring-2 ring-offset-1 ring-offset-background",
      )}
    >
      {/* v2.6.21 T-1072：可点击头部（折叠/展开整个列） */}
      <div
        data-testid={`kanban-col-header-${column.value}`}
        style={{ background: withAlpha(column.color, 0.35) }}
        // v2.6.22 T-1073：列头可拖动重排（draggable=true + onDragStart/End）
        //   draggable 元素必须是 button/div 自身；按钮内联触发 onClick
        className={cn(
          "flex w-full items-center justify-between rounded-t-[6px] px-2.5 py-1.5 text-left",
          dragOverColValue === column.value && dragColValue && dragColValue !== column.value
            ? "ring-2 ring-primary/60"
            : "",
        )}
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          setDragColValue(column.value);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", `col:${column.value}`);
        }}
        onDragEnd={() => {
          setDragColValue(null);
          setDragOverColValue(null);
        }}
        onDragOver={(e) => {
          if (dragColValue && dragColValue !== column.value) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setDragOverColValue(column.value);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragOverColValue(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const data = e.dataTransfer?.getData("text/plain") ?? "";
          if (data.startsWith("col:")) {
            onColumnDrop(column.value);
          }
          setDragOverColValue(null);
        }}
      >
        {/* v2.6.22 T-1073：拖动手柄（视觉提示） */}
        <GripVertical className="h-3 w-3 shrink-0 cursor-grab text-muted-foreground/60 active:cursor-grabbing" />
        <button
          type="button"
          onClick={(e) => {
            // v2.6.22 T-1073：阻止冒泡到列头 draggable 容器，避免拖动误触发
            e.stopPropagation();
            onToggleCollapse();
          }}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? `展开 ${column.label}` : `折叠 ${column.label}`}
          data-testid={`kanban-col-header-btn-${column.value}`}
          className="flex flex-1 items-center gap-1.5"
        >
          {isCollapsed ? (
            <ChevronRight className="h-3.5 w-3.5 text-foreground/70" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-foreground/70" />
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
          <span className="text-sm font-semibold text-foreground/90">{column.label}</span>
        </button>
        <span
          data-testid={`kanban-col-count-${column.value}`}
          className="rounded-full bg-white/60 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-foreground/70"
        >
          {tasks.length}
        </span>
      </div>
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

  // v2.6.23 T-1077.3：标签数据 + 跳转
  const { data: tags = [] } = useTags();
  const navigate = useNavigate();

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
