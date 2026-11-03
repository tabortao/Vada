/**
 * TimelineRow 时间轴表头 / 任务行（v2.30.6）
 *
 * 职责：
 * - [TimelineHeader]：左侧「任务 + 日期范围」+ 右侧按天刻度（周末底色 / 今日高亮 + 今天标注）
 * - [TimelineRow]：左侧任务信息（状态圆点 / 标题 / 时间 / 标签 / 优先级）+ 右侧任务条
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
import { CheckCircle2, Circle } from "lucide-react";
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";
import type { TaskStatus } from "@/types/taskStatus";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
import { cn } from "@/lib/cn";
import { resolveStatusDisplay } from "@/lib/statusDisplay";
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

/** 左侧时间信息：开始 / 结束（未定义不显示）/ 完成 + 优先级 */
function TimelineTaskMeta({
  task,
  statusMap,
  now,
}: {
  task: Task;
  statusMap: Map<string, TaskStatus>;
  now: Date;
}) {
  const kind = getTaskKind(task, statusMap);
  const start = getTaskStartDate(task, now);
  const end = getTaskEndDate(task, now);
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
      <span className="inline-flex items-center gap-0.5">开始 {formatMonthDay(start)}</span>
      {task.due_date && <span>结束 {formatMonthDay(end)}</span>}
      {kind === "completed" && task.completed_at && (
        <span>完成 {formatMonthDay(new Date(task.completed_at))}</span>
      )}
      <span className="rounded bg-secondary px-1">P{task.priority}</span>
    </div>
  );
}

/** 左侧固定任务信息列 */
function TimelineTaskInfo({
  task,
  tags,
  statusMap,
  now,
  onOpenDetail,
  onComplete,
}: Omit<RowProps, "days" | "windowStart" | "todayIndex" | "dayWidth" | "padLeft" | "visibleDays">) {
  const kind = getTaskKind(task, statusMap);
  const disp = resolveStatusDisplay(task.status, statusMap);

  return (
    <div
      className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-border bg-background px-3"
      style={{ width: TIMELINE_LEFT_WIDTH }}
    >
      <button
        type="button"
        aria-label={kind === "completed" ? "标记未完成" : "标记完成"}
        data-testid={`timeline-toggle-${task.id}`}
        onClick={(e) => {
          e.stopPropagation();
          onComplete?.(task);
        }}
        className="shrink-0 rounded-full p-0.5 transition-colors hover:bg-secondary"
        style={{ color: disp.color }}
      >
        {kind === "completed" ? (
          <CheckCircle2 className="h-4 w-4" />
        ) : (
          <Circle className="h-4 w-4" />
        )}
      </button>

      <div
        className="min-w-0 flex-1 cursor-pointer"
        onClick={() => onOpenDetail(task.id)}
        data-testid={`timeline-info-${task.id}`}
      >
        <div
          className={cn(
            "truncate text-sm font-medium",
            (kind === "completed" || kind === "cancelled") &&
              "text-muted-foreground line-through",
          )}
          title={task.title}
        >
          {task.title}
        </div>
        <TimelineTaskMeta task={task} statusMap={statusMap} now={now} />
        {task.tag_ids.length > 0 && (
          <TagBadgeList tagIds={task.tag_ids} tags={tags} maxVisible={2} className="mt-1" />
        )}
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
}: Omit<RowProps, "tags" | "days" | "todayIndex" | "onComplete" | "padLeft"> & {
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
}: Omit<RowProps, "tags" | "onComplete" | "padLeft">) {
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

/** 单行：左侧任务信息 + 右侧甘特网格 */
export function TimelineRow(props: RowProps) {
  return (
    <div
      className="flex h-16 border-b border-border last:border-b-0"
      data-testid={`timeline-row-${props.task.id}`}
    >
      <TimelineTaskInfo
        task={props.task}
        tags={props.tags}
        statusMap={props.statusMap}
        now={props.now}
        onOpenDetail={props.onOpenDetail}
        onComplete={props.onComplete}
      />
      {/* 小数天补齐：与表头同一偏移，保证任务条与日期列严格对齐 */}
      {props.padLeft > 0 && (
        <div aria-hidden className="shrink-0" style={{ width: props.padLeft }} />
      )}
      <TimelineGrid
        task={props.task}
        days={props.days}
        windowStart={props.windowStart}
        todayIndex={props.todayIndex}
        dayWidth={props.dayWidth}
        visibleDays={props.visibleDays}
        statusMap={props.statusMap}
        now={props.now}
        onOpenDetail={props.onOpenDetail}
      />
    </div>
  );
}
