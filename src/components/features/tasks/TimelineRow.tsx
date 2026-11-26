﻿﻿/**
 * TimelineRow 时间轴表头 / 任务行（v2.30.6）
 *
 * 职责：
 * - [TimelineHeader]：左侧「任务 + 日期范围」+ 右侧按天刻度（周末底色 / 今日高亮 + 今天标注）
 * - [TimelineRow]：左侧任务信息（状态圆点 / 标题 / **所属项目** / 标签）+ 右侧任务条
 *
 * v2.30.7 拖拽排序（用户反馈）：行内使用 @dnd-kit/useSortable 注册可拖拽节点，
 * DndContext + SortableContext 由 [TimelineView] 包裹（只对**当前页**的行生效），
 * 排序结果通过 `useTaskDnd` 写入 `sort_order`；拖拽时若当前排序不是 manual，自动切到 manual。
 *
 * v2.30.7 变更（用户反馈）：
 * 1. 左侧任务信息下方**不再重复显示开始 / 结束 / 完成时间**（右侧任务条本身就是起止时间的可视化），
 *    改为显示任务所属项目（色点 + 项目名，无项目显示「收件箱」，与列表视图 TaskItem 一致）。
 * 2. 每一行接入 [TaskContextMenu]（与列表视图相同的右键菜单）：
 *    编辑 / 复制 / 置顶 / 移动 / 提醒 / 优先级 / 状态 / 标签 / 开始专注 / 删除。
 *    其中「提醒 / 优先级 / 状态 / 标签 / 开始专注 / 置顶」在本组件内部用 hooks 完成（0 prop drilling），
 *    「编辑 / 删除 / 移动」需要上层弹窗与确认框，由 Tasks.tsx 经 TimelineView 透传。
 *
 * 任务条三种形态（v2.30.6）：
 * 1. `solid`：真实时间段在窗口内；起点早于窗口 / 终点晚于窗口时，被裁切的一侧加斜线省略纹理
 *    （提示「这段在窗口外，被省略了」）
 * 2. `pastFiller`：整段都早于窗口 → 在左边缘画一个小填充段（虚线 + 斜线 + 省略号）
 * 3. `futureFiller`：整段都晚于窗口 → 在右边缘画一个小填充段
 *
 * 日宽由 `TimelineView` 按视口宽度自适应后传入（窄屏压缩、宽屏放大），
 * 纯日期 / 进度计算在 [lib/timeline.ts](../../../lib/timeline.ts)。
 */
import { useCallback, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";
import type { Project } from "@/types/project";
import type { TaskStatus } from "@/types/taskStatus";
import { TimelineTaskInfo } from "@/components/features/tasks/TimelineTaskInfo";
import { TaskContextMenu } from "@/components/features/tasks/TaskContextMenu";
import { ReminderDialog } from "@/components/features/tasks/ReminderDialog";
import { useUpdateTask, useSetTaskStatus } from "@/hooks/useTasks";
import { useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { useTaskActions } from "@/hooks/useTaskActions";
import { cn } from "@/lib/cn";
import { PRIORITY_COLORS } from "@/lib/format";
import {
  TIMELINE_LEFT_WIDTH,
  formatMonthDay,
  getTaskEndDate,
  getTaskKind,
  getTaskStartDate,
  getTimelineBarGeometry,
  type TimelineBarGeometry,
} from "@/lib/timeline";

const WEEKDAY_LABELS = ["日", "一", "二", "三", "四", "五", "六"];

interface RowProps {
  task: Task;
  tags: Tag[];
  /** 全部项目：左侧项目名展示 + 右键菜单「移动 ▸ 项目」子菜单 */
  projects: Project[];
  statusMap: Map<string, TaskStatus>;
  days: Date[];
  windowStart: Date;
  todayIndex: number;
  now: Date;
  /** 自适应单日列宽（px） */
  dayWidth: number;
  /** 日期网格整体右移量（px）：让今天列像素级居中 */
  padLeft: number;
  /** 初始视口内可见天数：未来方向省略段贴在此处右边缘（不滚动也能看到） */
  visibleDays: number;
  onOpenDetail: (taskId: string) => void;
  onComplete?: (task: Task) => void;
  /** 右键菜单「编辑」：打开 TaskFormDialog（由上层处理） */
  onEdit: (task: Task) => void;
  /** 右键菜单「删除」：上层弹确认框后软删除 */
  onDelete: (task: Task) => void;
  /** 右键菜单「移动」：projectId = null 表示收件箱 */
  onMove: (taskId: string, projectId: string | null) => void;
  /** v2.30.7：是否参与拖拽排序（TimelineView 传 true；默认 false 不改变旧行为） */
  draggable?: boolean;
}

/**
 * 表头：左侧标题 + 右侧日期刻度（今天列额外标注「今天」）。
 * 日期范围只显示**初始视口内**的可见日期，避免把横向滚动余量（+30 天）也算进去造成误解。
 */
export function TimelineHeader({
  days,
  todayIndex,
  dayWidth,
  padLeft,
  visibleDays,
}: {
  days: Date[];
  todayIndex: number;
  dayWidth: number;
  padLeft: number;
  visibleDays: number;
}) {
  const lastVisible = days[Math.min(Math.max(visibleDays - 1, 0), days.length - 1)];
  return (
    <div className="sticky top-0 z-20 flex border-b border-border bg-background/95 backdrop-blur">
      <div
        className="sticky left-0 z-30 flex shrink-0 items-center gap-2 border-r border-border bg-background px-3 py-2"
        style={{ width: TIMELINE_LEFT_WIDTH }}
      >
        <span className="text-xs font-medium">任务</span>
        <span className="text-[10px] text-muted-foreground">
          {days.length > 0 && lastVisible ? `${formatMonthDay(days[0])} — ${formatMonthDay(lastVisible)}` : ""}
        </span>
      </div>
      {/* 小数天补齐：让今天列像素级落在日期区正中 */}
      {padLeft > 0 && <div aria-hidden className="shrink-0" style={{ width: padLeft }} />}
      <div className="flex shrink-0" style={{ width: days.length * dayWidth }}>
        {days.map((d, i) => {
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          const today = i === todayIndex;
          return (
            <div
              key={i}
              className={cn(
                "flex shrink-0 flex-col items-center justify-center border-r border-border text-[10px] leading-tight",
                weekend && "bg-muted/30",
                today && "bg-primary/15 font-semibold text-primary",
              )}
              style={{ width: dayWidth }}
              data-testid={today ? "timeline-today" : undefined}
            >
              {(i === 0 || d.getDate() === 1) && (
                <span className="text-[9px] text-muted-foreground">{d.getMonth() + 1}月</span>
              )}
              <span>{d.getDate()}</span>
              <span
                className={cn(
                  "whitespace-nowrap leading-none",
                  today ? "text-[9px] font-semibold text-primary" : "text-muted-foreground",
                )}
              >
                {today ? "今天" : WEEKDAY_LABELS[d.getDay()]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 周末 / 今日列底色 */
function TimelineDayBackground({
  days,
  todayIndex,
  dayWidth,
}: {
  days: Date[];
  todayIndex: number;
  dayWidth: number;
}) {
  return (
    <>
      {days.map((d, i) => {
        const weekend = d.getDay() === 0 || d.getDay() === 6;
        const today = i === todayIndex;
        if (!weekend && !today) return null;
        return (
          <span
            key={i}
            className={cn(
              "pointer-events-none absolute inset-y-0",
              weekend && "bg-muted/30",
              today && "border-x border-primary/40 bg-primary/10",
            )}
            style={{ left: i * dayWidth, width: dayWidth }}
          />
        );
      })}
    </>
  );
}

/** 斜线纹理：表示「这段时间被省略」（被裁切的端点 / 窗口外的填充段） */
function elidedHatch(color: string): string {
  return `repeating-linear-gradient(135deg, ${color}66 0 2px, transparent 2px 6px)`;
}

/** 生成条形 tooltip：说明哪些时间段被省略 */
function buildBarTooltip(
  task: Task,
  geo: TimelineBarGeometry,
  start: Date,
  end: Date,
): string {
  const omittedParts: string[] = [];
  if (geo.mode === "pastFiller") omittedParts.push("整段早于时间轴显示范围（左侧省略段）");
  else if (geo.mode === "futureFiller") omittedParts.push("整段晚于时间轴显示范围（右侧省略段）");
  if (geo.clippedStart && geo.mode === "solid") omittedParts.push("起点早于显示范围");
  if (geo.clippedEnd && geo.mode === "solid") omittedParts.push("终点晚于显示范围");
  const omitted = omittedParts.length > 0 ? `（${omittedParts.join("；")}）` : "";
  return `${omitted}开始 ${formatMonthDay(start)} → ${
    task.due_date ? `结束 ${formatMonthDay(end)}` : "未设结束"
  }，优先级 P${task.priority}，进度 ${geo.progress}%`;
}

/** 单个任务条（colors = 优先级；solid 段内部填充 = 时间进度；窗口外 = 小省略段） */
function TimelineBar({
  task,
  statusMap,
  now,
  windowStart,
  dayWidth,
  windowDays,
  visibleDays,
  onOpenDetail,
}: Omit<
  RowProps,
  "tags" | "days" | "todayIndex" | "onComplete" | "padLeft" | "projects" | "onEdit" | "onDelete" | "onMove"
> & {
  windowDays: number;
}) {
  const kind = getTaskKind(task, statusMap);
  // v2.30.3：条形颜色改为优先级色（P0 红 / P1 橙 / P2 靛 / P3 灰），状态仍由左侧圆点表达
  const color = PRIORITY_COLORS[task.priority] ?? "#5B5BD6";
  const geo = getTimelineBarGeometry(
    task,
    windowStart,
    statusMap,
    now,
    dayWidth,
    windowDays,
    visibleDays,
  );
  if (geo.width <= 0) return null;
  const start = getTaskStartDate(task, now);
  const end = getTaskEndDate(task, now);
  const tooltip = buildBarTooltip(task, geo, start, end);
  const isFiller = geo.mode !== "solid";

  return (
    <button
      type="button"
      title={tooltip}
      aria-label={`${task.title}，进度 ${geo.progress}%`}
      data-testid={`timeline-bar-${task.id}`}
      data-mode={geo.mode}
      onClick={() => onOpenDetail(task.id)}
      className={cn(
        "absolute top-1/2 flex h-5 -translate-y-1/2 items-center overflow-hidden border text-left shadow-sm transition-all hover:shadow-md",
        isFiller ? "justify-center rounded-md border-dashed" : "rounded-full",
        !isFiller && kind === "completed" && "opacity-60",
      )}
      style={{
        left: geo.left,
        width: geo.width,
        borderColor: `${color}AA`,
        color,
        background: isFiller ? elidedHatch(color) : `linear-gradient(90deg, ${color}40, ${color}1F)`,
        // 起点 / 终点被裁切时对应圆角改成直角，暗示条形在窗口外继续延伸
        borderTopLeftRadius: geo.clippedStart && !isFiller ? 0 : undefined,
        borderBottomLeftRadius: geo.clippedStart && !isFiller ? 0 : undefined,
        borderTopRightRadius: geo.clippedEnd && !isFiller ? 0 : undefined,
        borderBottomRightRadius: geo.clippedEnd && !isFiller ? 0 : undefined,
      }}
    >
      {isFiller ? (
        <span className="relative text-[10px] font-semibold leading-none" style={{ color }}>
          …{geo.mode === "pastFiller" ? "更早" : "更晚"}…
        </span>
      ) : (
        <>
          <span
            className="h-full shrink-0 transition-[width]"
            style={{
              width: `${geo.progress}%`,
              background: `linear-gradient(90deg, ${color}, ${color}D9)`,
            }}
          />
          {/* 被裁切的一端加斜线省略纹理：表示窗口外还有一段被省略的时间 */}
          {geo.clippedStart && (
            <span
              aria-hidden
              data-testid={`timeline-bar-elided-start-${task.id}`}
              className="pointer-events-none absolute inset-y-0 left-0"
              style={{ width: 10, backgroundImage: elidedHatch(color) }}
            />
          )}
          {geo.clippedEnd && (
            <span
              aria-hidden
              data-testid={`timeline-bar-elided-end-${task.id}`}
              className="pointer-events-none absolute inset-y-0 right-0"
              style={{ width: 10, backgroundImage: elidedHatch(color) }}
            />
          )}
          {geo.width >= 40 && (
            <span
              className="pointer-events-none absolute right-1 rounded bg-background/85 px-1 text-[10px] font-medium leading-none"
              style={{ color }}
            >
              {geo.progress}%
            </span>
          )}
        </>
      )}
    </button>
  );
}

/** 右侧按天网格（任务条 + 今日列高亮） */
function TimelineGrid({
  task,
  days,
  windowStart,
  todayIndex,
  dayWidth,
  statusMap,
  now,
  visibleDays,
  onOpenDetail,
}: Omit<RowProps, "tags" | "onComplete" | "padLeft" | "projects" | "onEdit" | "onDelete" | "onMove">) {
  return (
    <div
      className="relative shrink-0"
      style={{
        width: days.length * dayWidth,
        backgroundImage:
          "repeating-linear-gradient(to right, hsl(var(--border)) 0, hsl(var(--border)) 1px, transparent 1px, transparent " +
          `${dayWidth}px)`,
      }}
    >
      <TimelineDayBackground days={days} todayIndex={todayIndex} dayWidth={dayWidth} />
      <TimelineBar
        task={task}
        statusMap={statusMap}
        now={now}
        windowStart={windowStart}
        dayWidth={dayWidth}
        windowDays={days.length}
        visibleDays={visibleDays}
        onOpenDetail={onOpenDetail}
      />
    </div>
  );
}

/**
 * 单行：左侧任务信息 + 右侧甘特网格。
 *
 * v2.30.7：整行包在 [TaskContextMenu] 里，右键任意位置（任务信息 / 任务条 / 空白网格）都能弹出
 * 与列表视图一致的任务菜单；菜单的高频操作在本行内部完成，编辑 / 删除 / 移动交给上层。
 */
export function TimelineRow(props: RowProps) {
  const { task, tags, projects, statusMap, now, onOpenDetail, onComplete, onEdit, onDelete, onMove, draggable } =
    props;

  // v2.30.7：拖拽排序（@dnd-kit/useSortable）
  // - disabled 由 draggable 控制；hook 必须在顶层调用，因此始终注册（disabled 时不响应）
  // - DndContext + SortableContext 由 TimelineView 包裹当前页的行
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, disabled: !draggable });

  // 右键菜单内部 handler 所需的 hooks（与列表视图 TaskItem 完全同构）
  const updateTask = useUpdateTask();
  const setStatusMutation = useSetTaskStatus();
  const statusOptions = useTaskStatusOptions();
  const { startFocus } = useTaskActions();
  const [reminderOpen, setReminderOpen] = useState(false);

  /** 置顶 / 取消置顶：切换 is_favorite */
  const handlePin = useCallback(() => {
    updateTask.mutate({ id: task.id, input: { is_favorite: !task.is_favorite } });
  }, [task.id, task.is_favorite, updateTask]);

  /** 设置优先级（P0~P3） */
  const handleSetPriority = useCallback(
    (priority: number) => {
      updateTask.mutate({ id: task.id, input: { priority } });
    },
    [task.id, updateTask],
  );

  /** 设置标签（覆盖式 tag_ids，由 TaskContextMenu 计算新数组） */
  const handleSetTags = useCallback(
    (tagIds: string[]) => {
      updateTask.mutate({ id: task.id, input: { tag_ids: tagIds } });
    },
    [task.id, updateTask],
  );

  /** 打开 ReminderDialog（「提醒」菜单项触发） */
  const handleSetReminder = useCallback(() => {
    setReminderOpen(true);
  }, []);

  /** 启动专注（番茄钟 / 自由计时），由 useTaskActions 封装完整流程 */
  const handleStartFocus = useCallback(
    (mode: "pomodoro" | "free") => {
      void startFocus(task, mode);
    },
    [task, startFocus],
  );

  /** 切换状态（「状态 ▸」子菜单触发） */
  const handleSetStatus = useCallback(
    (status: string) => {
      setStatusMutation.mutate({ id: task.id, status });
    },
    [task.id, setStatusMutation],
  );

  return (
    <>
      {/*
       * 拖拽排序时用一个包裹层承接 useSortable 的 ref / transform / listeners：
       * - 包裹层是滚动画布的直接子元素，行边框挂在这里 `last:border-b-0` 才能命中最后一行
       * - 整行可拖（PointerSensor 有 5px 激活距离，点击状态圆点 / 任务条仍正常触发）
       */}
      <div
        ref={draggable ? setNodeRef : undefined}
        style={
          draggable
            ? {
                transform: CSS.Transform.toString(transform),
                transition,
              }
            : undefined
        }
        className={cn(
          "border-b border-border last:border-b-0",
          draggable && "cursor-grab active:cursor-grabbing",
          isDragging && "relative z-10 opacity-60",
        )}
        {...(draggable ? attributes : {})}
        {...(draggable ? listeners : {})}
        data-testid={draggable ? `timeline-sortable-row-${task.id}` : undefined}
      >
        <TaskContextMenu
          task={task}
          projects={projects}
          tags={tags}
          onEdit={() => onEdit(task)}
          onPin={handlePin}
          onMove={(projectId) => onMove(task.id, projectId)}
          onDelete={() => onDelete(task)}
          onSetReminder={handleSetReminder}
          onSetPriority={handleSetPriority}
          onSetTags={handleSetTags}
          onStartFocus={handleStartFocus}
          statusOptions={statusOptions}
          onSetStatus={handleSetStatus}
        >
          <div className="flex h-16" data-testid={`timeline-row-${task.id}`}>
            <TimelineTaskInfo
              task={task}
              tags={tags}
              projects={projects}
              statusMap={statusMap}
              onOpenDetail={onOpenDetail}
              onComplete={onComplete}
            />
            {/* 小数天补齐：与表头同一偏移，保证任务条与日期列严格对齐 */}
            {props.padLeft > 0 && (
              <div aria-hidden className="shrink-0" style={{ width: props.padLeft }} />
            )}
            <TimelineGrid
              task={task}
              days={props.days}
              windowStart={props.windowStart}
              todayIndex={props.todayIndex}
              dayWidth={props.dayWidth}
              visibleDays={props.visibleDays}
              statusMap={statusMap}
              now={now}
              onOpenDetail={onOpenDetail}
            />
          </div>
        </TaskContextMenu>
      </div>

      {/* 右键菜单「提醒」→ 局部渲染 ReminderDialog（与 TaskItem / KanbanCard 一致） */}
      <ReminderDialog open={reminderOpen} onOpenChange={setReminderOpen} task={task} />
    </>
  );
}
