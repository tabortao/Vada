/**
 * 任务甘特时间轴纯函数（v2.30.6）
 *
 * 职责：
 * - 按视口宽度自适应日宽（窄屏压缩、宽屏放大），保证不同窗口尺寸下时间轴都合理可读
 * - 按「可视天数」构造**恒定以今天为中心**的日期窗口（今天固定为第 `leftDays` 列，
 *   `scrollLeft = 0` 时即居中，不依赖任何滚动计算）
 * - 计算任务条几何（左偏移 / 宽度 / 时间进度百分比）；窗口外的任务用左右**小填充段**表示
 * - 时间轴筛选（全部 / 逾期 / 进行中 / 已完成 / 今日到期）与搜索（标题 / 标签）
 *
 * 设计要点（v2.30.6 重写窗口）：
 * - 窗口长度 = 今天之前的 `leftDays` 列 + 今天 + 之后的 `rightDays` 列，
 *   其中 `leftDays ≈ 可视天数 / 2`，因此今天列天然落在日期区正中间
 * - 窗口之外的任务不再拉伸时间轴，而是在最近边缘画一个 `TIMELINE_FILLER_WIDTH` 的小填充段
 *   （虚线 + 省略号），提示「还有更早 / 更晚的时间段被省略」
 * - 所有日期按**本地时区零点**对齐，避免跨时区导致列错位
 * - 纯函数不依赖 React / DOM，便于单测；可选 `now` 参数用于测试固定"今天"
 */
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";

/** 时间轴筛选键（对应工具栏筛选胶囊） */
export type TimelineFilterKey = "all" | "overdue" | "doing" | "completed" | "dueToday";

/** 筛选胶囊定义（顺序与 UI 一致） */
export const TIMELINE_FILTER_OPTIONS: { key: TimelineFilterKey; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "overdue", label: "逾期" },
  { key: "doing", label: "进行中" },
  { key: "completed", label: "已完成" },
  { key: "dueToday", label: "今日到期" },
];

/** 单日列宽默认值（未测量到视口宽度时的兜底，px） */
export const TIMELINE_DAY_WIDTH = 36;

/** 自适应日宽下限：窄窗口下压缩列宽，仍能看出时间轴（px） */
export const TIMELINE_MIN_DAY_WIDTH = 20;

/** 自适应日宽上限：宽屏下放大列宽，避免日期过密（px） */
export const TIMELINE_MAX_DAY_WIDTH = 44;

/** 视口中期望展示的日期列数（决定自适应日宽大小） */
export const TIMELINE_TARGET_VISIBLE_DAYS = 34;

/** 未测量宽度（首帧 / jsdom）时的兜底可视天数 */
export const TIMELINE_FALLBACK_VISIBLE_DAYS = 34;

/** 今天之后额外保留的可横向滚动天数（可继续向右查看未来任务） */
export const TIMELINE_SCROLL_FUTURE_DAYS = 30;

/** 窗口外任务在边缘显示的「省略填充段」宽度（px） */
export const TIMELINE_FILLER_WIDTH = 44;

/** 左侧任务信息列宽（px） */
export const TIMELINE_LEFT_WIDTH = 248;

/** 最小可渲染的任务条宽度（px） */
const MIN_BAR_WIDTH = 8;

/**
 * 参与窗口规划的日期区宽度上限（px）。
 *
 * 为什么需要有上限：时间轴画布（含 30 天横向滚动余量）本身就比视口宽，
 * 若外层容器（如 Radix ScrollArea 的 `display: table` 包装层）宽度会被内容撑大，
 * 「容器变宽 → 画布更宽 → 容器再变宽」会形成正反馈，主线程被无限 setState 锁死（v2.30.7 卡死事故）。
 * 正常视口最大也就 4K 级别（约 3700px），因此封顶 4096：既不影响任何真实窗口的居中，
 * 又能保证任何异常测量值都不会把画布继续撑大。
 */
const TIMELINE_MAX_PLAN_WIDTH = 4096;


/** 状态字典的最小结构（只需 kind，兼容 TaskStatus 完整类型） */
export type TimelineStatusMap = Map<string, { kind: string }>;

/** 取本地日期零点 */
export function startOfLocalDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

/** 两个日期相差的天数（按本地零点对齐，b - a） */
export function diffLocalDays(a: Date, b: Date): number {
  const ms = startOfLocalDay(a).getTime() - startOfLocalDay(b).getTime();
  return Math.round(ms / 86_400_000);
}

/** 日期加 n 天（返回新 Date） */
export function addLocalDays(d: Date, n: number): Date {
  const r = startOfLocalDay(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** 解析任务开始日期：started_at → created_at → now */
export function getTaskStartDate(task: Task, now: Date = new Date()): Date {
  const iso = task.started_at ?? task.created_at;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? new Date(now) : d;
}

/**
 * 解析任务结束日期：
 * - 有 due_date → due_date（未完成任务的计划结束）
 * - 已完成且无 due_date → completed_at
 * - 否则 → 开始日期（无结束时间时画单日条，不用今天拉伸）
 */
export function getTaskEndDate(task: Task, now: Date = new Date()): Date {
  const start = getTaskStartDate(task, now);
  if (task.due_date) {
    const d = new Date(task.due_date);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (task.completed_at) {
    const d = new Date(task.completed_at);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return start;
}

/** 根据状态值解析 kind（字典缺失时按历史约定兜底） */
export function getTaskKind(
  task: Task,
  statusMap?: TimelineStatusMap,
): "active" | "completed" | "cancelled" {
  const kind = statusMap?.get(task.status)?.kind;
  if (kind === "completed" || kind === "cancelled" || kind === "active") return kind;
  if (task.status === "done") return "completed";
  if (task.status === "cancelled") return "cancelled";
  return "active";
}

/**
 * 按日期区可用宽度计算自适应日宽。
 *
 * 目标是在视口内展示约 {@link TIMELINE_TARGET_VISIBLE_DAYS} 天：
 * - 窄窗口按比例压缩，但不低于 {@link TIMELINE_MIN_DAY_WIDTH}，保证日期仍可辨认
 * - 宽屏按比例放大，但不超过 {@link TIMELINE_MAX_DAY_WIDTH}，避免列过宽
 *
 * @param dateAreaWidth 日期区可用宽度（视口宽 - 左侧任务信息列），非正值表示未测量
 * @returns 单日列宽（px）；未测量时返回默认 {@link TIMELINE_DAY_WIDTH}
 */
export function computeTimelineDayWidth(dateAreaWidth: number): number {
  if (!Number.isFinite(dateAreaWidth) || dateAreaWidth <= 0) return TIMELINE_DAY_WIDTH;
  const raw = Math.round(dateAreaWidth / TIMELINE_TARGET_VISIBLE_DAYS);
  return Math.min(TIMELINE_MAX_DAY_WIDTH, Math.max(TIMELINE_MIN_DAY_WIDTH, raw));
}

export interface TimelineWindowPlan {
  /** 自适应后的单日列宽（px） */
  dayWidth: number;
  /** 今天之前的列数：今天固定为第 `leftDays` 列，`scrollLeft = 0` 时即居中 */
  leftDays: number;
  /** 今天之后的列数（含用于横向滚动的额外天数） */
  rightDays: number;
  /** 日期网格整体右移量（px）：补足"整列"无法对齐的小数天差，使今天列像素级居中 */
  padLeft: number;
  /** 初始视口内可见的列数（不含横向滚动余量）：窗口外任务的填充段贴在此处右边缘 */
  visibleDays: number;
}

/**
 * 根据日期区可用宽度生成时间轴窗口规划（v2.30.7）。
 *
 * 关键 1：窗口**不是**由任务日期撑开的，而是严格按可视天数切分，
 * 今天固定落在第 `leftDays` 列，因此无需任何 `scrollLeft` 计算，
 * 滚到最左端（`scrollLeft = 0`）时今天天然在日期区中间。
 * 整列宽度只能取整，`padLeft` 再把不足一天的偏差补回，做到像素级居中。
 * 视口之外的任务由 `getTimelineBarGeometry` 用左右小填充段表示。
 *
 * 关键 2：参与规划的宽度封顶 {@link TIMELINE_MAX_PLAN_WIDTH}，
 * 防止「容器被画布撑宽 → 规划出更多列 → 画布更宽」的正反馈（v2.30.7 卡死事故）。
 *
 * @param dateAreaWidth 日期区可用宽度（视口宽 - 左侧任务信息列），非正值表示未测量
 */
export function computeTimelineWindowPlan(dateAreaWidth: number): TimelineWindowPlan {
  const measured = Number.isFinite(dateAreaWidth) && dateAreaWidth > 0;
  // v2.30.7：规划宽度封顶，切断「容器被内容撑宽 ↔ 可视天数变多」的正反馈（会导致卡死）
  const planWidth = measured ? Math.min(dateAreaWidth, TIMELINE_MAX_PLAN_WIDTH) : 0;
  const dayWidth = computeTimelineDayWidth(planWidth);
  const visibleDays = measured
    ? Math.min(
        TIMELINE_TARGET_VISIBLE_DAYS,
        Math.max(7, Math.floor(planWidth / dayWidth)),
      )
    : TIMELINE_FALLBACK_VISIBLE_DAYS;
  // 今天之前保留 floor((可视天数 - 1) / 2) 天，使今天列尽量贴近日期区中心
  const leftDays = Math.max(0, Math.floor((visibleDays - 1) / 2));
  const visibleRightDays = Math.max(1, visibleDays - leftDays - 1);
  // 日期区中心 - 今天列中心 = 需要补的像素
  // 宽屏日宽封顶 44px 后，34 天不足满屏，padLeft 可能大于一个日宽（这是正常的居中补齐）；
  // 它由封顶后的 planWidth 推导，因此本身也是有界的，不会反向撑大画布
  const padLeft = measured
    ? Math.max(0, Math.round(planWidth / 2 - (leftDays * dayWidth + dayWidth / 2)))
    : 0;
  return {
    dayWidth,
    leftDays,
    rightDays: visibleRightDays + TIMELINE_SCROLL_FUTURE_DAYS,
    padLeft,
    visibleDays,
  };
}

/**
 * 构造以今天为中心的日期窗口。
 *
 * @param now 今天（测试可注入）
 * @param leftDays 今天之前的列数
 * @param rightDays 今天之后的列数
 * @returns 连续的本地零点日期数组（升序），今天位于下标 `leftDays`
 */
export function buildCenteredTimelineDays(now: Date, leftDays: number, rightDays: number): Date[] {
  const left = Math.max(0, Math.floor(leftDays));
  const right = Math.max(0, Math.floor(rightDays));
  const today = startOfLocalDay(now);
  return Array.from({ length: left + right + 1 }, (_, i) => addLocalDays(today, i - left));
}

/** 任务条渲染形态：正常段 / 左侧省略填充段 / 右侧省略填充段 */
export type TimelineBarMode = "solid" | "pastFiller" | "futureFiller";

export interface TimelineBarGeometry {
  /** 相对时间轴网格左侧的像素偏移 */
  left: number;
  /** 条形宽度（px）；0 表示不渲染 */
  width: number;
  /** 时间进度 0-100（已完成 = 100） */
  progress: number;
  /** 渲染形态 */
  mode: TimelineBarMode;
  /** 任务开始日期早于窗口起点（历史被省略，条形左侧已裁切） */
  clippedStart: boolean;
  /** 任务结束日期晚于窗口终点（远期被省略，条形右侧已裁切） */
  clippedEnd: boolean;
}

/** 计算任务条进度：已完成固定 100%，无截止日期为 0%，其余按今天在区间中的比例 */
function computeTimelineBarProgress(
  task: Task,
  statusMap?: TimelineStatusMap,
  now: Date = new Date(),
): number {
  if (getTaskKind(task, statusMap) === "completed") return 100;
  // 无截止日期（结束 = 开始）时视为 0%，避免把单日条画成"已过期 100%"
  if (!task.due_date) return 0;
  const startMs = getTaskStartDate(task, now).getTime();
  const endMs = new Date(task.due_date).getTime();
  if (!Number.isFinite(endMs) || endMs <= startMs) return 100;
  const ratio = (now.getTime() - startMs) / (endMs - startMs);
  return Math.max(0, Math.min(100, Math.round(ratio * 100)));
}

/**
 * 计算任务条几何。
 *
 * - 开始 / 结束按本地零点对齐，跨天任务至少占 1 天
 * - **窗口内**：绘制真实时间段；起点 / 终点超出窗口时裁到边缘（`clippedStart` / `clippedEnd`）
 * - **窗口外**：不拉伸时间轴，改在最近边缘画一个 {@link TIMELINE_FILLER_WIDTH} 的小填充段
 *   （`pastFiller` 左侧 / `futureFiller` 右侧），表示「还有一段被省略的时间」
 * - 进度按"今天在 [开始, 结束] 区间中的位置"计算，已完成固定 100%
 * - 开始日期晚于结束日期时按交换处理，避免负宽度
 *
 * @param windowStart 窗口第一天（本地零点）
 * @param dayWidth 单日列宽（自适应，默认 {@link TIMELINE_DAY_WIDTH}）
 * @param windowDays 窗口总天数（传入后按窗口边缘裁切 / 生成填充段）
 * @param visibleDays 初始视口内可见天数（可选）：未来方向的填充段贴在这里，
 *   保证 `scrollLeft = 0` 时用户就能看到「…更晚…」，而不是要先拖到网格最右端
 */
export function getTimelineBarGeometry(
  task: Task,
  windowStart: Date,
  statusMap?: TimelineStatusMap,
  now: Date = new Date(),
  dayWidth: number = TIMELINE_DAY_WIDTH,
  windowDays?: number,
  visibleDays?: number,
): TimelineBarGeometry {
  let start = startOfLocalDay(getTaskStartDate(task, now));
  let end = startOfLocalDay(getTaskEndDate(task, now));
  if (start.getTime() > end.getTime()) {
    const tmp = start;
    start = end;
    end = tmp;
  }

  const offsetStart = diffLocalDays(start, windowStart);
  // 结束日期按"次日零点"作为右边界，保证单日任务也占满一天
  const offsetEnd = diffLocalDays(end, windowStart) + 1;
  const hasWindow = !!windowDays && windowDays > 0;
  const windowRight = hasWindow ? windowDays * dayWidth : Number.POSITIVE_INFINITY;
  const progress = computeTimelineBarProgress(task, statusMap, now);

  if (hasWindow) {
    // 整段都在窗口左侧：用左边缘的小填充段表示「还有更早的时间段被省略」
    if (offsetEnd <= 0) {
      return {
        left: 0,
        width: TIMELINE_FILLER_WIDTH,
        progress,
        mode: "pastFiller",
        clippedStart: true,
        clippedEnd: false,
      };
    }
    // 整段都在窗口右侧：用右边缘的小填充段表示「还有更晚的时间段被省略」
    // 填充段贴在**初始视口**右边缘（visibleDays），确保不横向滚动也能看到这个提示
    if (offsetStart >= windowDays) {
      const edgeDays = visibleDays && visibleDays > 0 ? Math.min(visibleDays, windowDays) : windowDays;
      return {
        left: Math.max(0, edgeDays * dayWidth - TIMELINE_FILLER_WIDTH - 4),
        width: TIMELINE_FILLER_WIDTH,
        progress,
        mode: "futureFiller",
        clippedStart: false,
        clippedEnd: true,
      };
    }
  }

  const rawLeft = offsetStart * dayWidth;
  const rawRight = offsetEnd * dayWidth - 4;
  const clippedStart = rawLeft < 0;
  const clippedEnd = rawRight > windowRight;

  const left = Math.max(0, rawLeft);
  const right = Math.min(windowRight, Math.max(left + MIN_BAR_WIDTH, rawRight));
  return {
    left,
    width: Math.max(0, right - left),
    progress,
    mode: "solid",
    clippedStart,
    clippedEnd,
  };
}

/** 搜索匹配：标题 / 描述 / 标签名（不区分大小写） */
export function matchesTimelineSearch(task: Task, keyword: string, tags: Tag[] = []): boolean {
  const k = keyword.trim().toLowerCase();
  if (!k) return true;
  if (task.title.toLowerCase().includes(k)) return true;
  if (task.description && task.description.toLowerCase().includes(k)) return true;
  const tagMap = new Map(tags.map((t) => [t.id, t.name]));
  return task.tag_ids.some((id) => tagMap.get(id)?.toLowerCase().includes(k));
}

/** 两个日期是否同一天（本地时区） */
export function isSameLocalDay(a: Date, b: Date): boolean {
  return startOfLocalDay(a).getTime() === startOfLocalDay(b).getTime();
}

/** 格式化为 MM-DD（本地时区，时间轴表头 / 行信息用） */
export function formatMonthDay(d: Date): string {
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 截止日期是否早于今天（按日期比较，今天到期不算逾期） */
export function isPastDueDay(due: string | null | undefined, now: Date = new Date()): boolean {
  if (!due) return false;
  const d = new Date(due);
  if (Number.isNaN(d.getTime())) return false;
  return startOfLocalDay(d).getTime() < startOfLocalDay(now).getTime();
}

/** 是否命中某个时间轴筛选 */
export function matchesTimelineFilter(
  task: Task,
  filter: TimelineFilterKey,
  statusMap?: TimelineStatusMap,
  now: Date = new Date(),
): boolean {
  const kind = getTaskKind(task, statusMap);
  switch (filter) {
    case "overdue":
      return kind === "active" && isPastDueDay(task.due_date, now);
    case "doing":
      return kind === "active" && task.status === "doing";
    case "completed":
      return kind === "completed";
    case "dueToday":
      return kind !== "cancelled" && !!task.due_date && isSameLocalDay(new Date(task.due_date), now);
    case "all":
      // v2.30.3：全部页面不显示已完成任务，已完成需通过「已完成」胶囊单独查看
      return kind !== "completed";
    default:
      return true;
  }
}

/**
 * 按时间轴筛选 + 搜索过滤任务。
 * 优先级筛选由组件在调用前完成（便于筛选胶囊计数保持一致）。
 */
export function filterTimelineTasks(
  tasks: Task[],
  filter: TimelineFilterKey,
  statusMap?: TimelineStatusMap,
  keyword: string = "",
  tags: Tag[] = [],
  now: Date = new Date(),
): Task[] {
  return tasks.filter(
    (t) =>
      matchesTimelineFilter(t, filter, statusMap, now) &&
      matchesTimelineSearch(t, keyword, tags),
  );
}

/** 统计各筛选胶囊的任务数（搜索词会同时生效） */
export function countTimelineFilters(
  tasks: Task[],
  statusMap?: TimelineStatusMap,
  keyword: string = "",
  tags: Tag[] = [],
  now: Date = new Date(),
): Record<TimelineFilterKey, number> {
  const counts = {} as Record<TimelineFilterKey, number>;
  for (const opt of TIMELINE_FILTER_OPTIONS) {
    counts[opt.key] = filterTimelineTasks(tasks, opt.key, statusMap, keyword, tags, now).length;
  }
  return counts;
}
