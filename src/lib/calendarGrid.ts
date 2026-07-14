/**
 * 日历网格工具函数（v2.6.12 / T-1061）
 *
 * 4 视图（年/月/周/日程）共享的纯函数。集中放置便于单测。
 *
 * - taskDayKey / taskTimeKey：把任务映射到日历坐标（YYYY-MM-DD / HH:mm）
 * - buildMonthGrid：6×7 月视图网格
 * - buildYearMonths：4×3 年视图 12 个月小月历
 * - buildWeekColumns：7 列周视图时间轴
 * - groupAgendaByDay：日程视图按天分组
 * - WEEKDAY_LABELS / MONTH_LABELS：中文标签常量
 *
 * KISS：使用原生 Date，不引入 dayjs/date-fns 等重型日期库。
 */
import type { Task } from "@/types/task";

/** 周一到周日中文标签 */
export const WEEKDAY_LABELS = ["一", "二", "三", "四", "五", "六", "日"] as const;

/** 12 个月份中文标签 */
export const MONTH_LABELS = [
  "一月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "十一月",
  "十二月",
] as const;

// ──────────────────────────────────────────────────────────────────────────────
// 任务 → 日期 / 时间键
// ──────────────────────────────────────────────────────────────────────────────

/**
 * 任务日期 → YYYY-MM-DD（按本地时区，避免 ISO UTC 跨日）
 *
 * 选取规则：优先使用 due_date；若无 due_date 则用 created_at 兜底，
 * 保证无截止日期的任务仍能在日历上显示（落在创建日期当天）。
 *
 * @returns YYYY-MM-DD 字符串；如 due_date / created_at 都无效则返回 null
 */
export function taskDayKey(t: Task): string | null {
  const iso = t.due_date ?? t.created_at;
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 任务时间 → HH:mm（按本地时区）
 *
 * 解析规则：due_date 含 T 部分（即 ISO8601 带时间），提取 HH:mm；
 * 否则（只有日期部分）返回 null —— 表示"全天任务"，周视图放顶部，日程视图不显示时间。
 *
 * 兼容的 due_date 格式：
 * - `"2026-07-15T14:44:00.000Z"`（带 Z / UTC）→ 转本地时区读取
 * - `"2026-07-15T14:44:00"`（无 Z，本地时间）→ 直接读取
 * - `"2026-07-15T14:44"`（datetime-local 短格式）→ 直接读取
 *
 * @returns "HH:mm" 字符串；无时间或无效日期返回 null
 */
export function taskTimeKey(t: Task): string | null {
  if (!t.due_date) return null;
  // 必须含 T 才是带时间的 ISO8601
  if (!t.due_date.includes("T")) return null;
  // 截到分钟精度，兼容 "YYYY-MM-DDTHH:mm" / "YYYY-MM-DDTHH:mm:ss" / 带 Z 等格式
  // 让 Date 自己解析，再按本地时区格式化（getHours/getMinutes 永远返回本地时区）
  const d = new Date(t.due_date);
  if (isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

// ──────────────────────────────────────────────────────────────────────────────
// 月份 / 年份 / 周 工具
// ──────────────────────────────────────────────────────────────────────────────

/** Date → YYYY-MM-DD（本地时区） */
export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 一个月有多少天（1-31） */
export function daysInMonth(year: number, monthIdx: number): number {
  return new Date(year, monthIdx + 1, 0).getDate();
}

/** 当月第一天是星期几（0=Sun..6=Sat） */
export function firstDayOfMonthWeekday(year: number, monthIdx: number): number {
  return new Date(year, monthIdx, 1).getDay();
}

/** 给定一个 Date，返回所在周的周一（00:00 本地时区） */
export function startOfWeek(d: Date): Date {
  const result = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = result.getDay(); // 0=Sun
  const offset = dow === 0 ? -6 : 1 - dow; // 周一为周首
  result.setDate(result.getDate() + offset);
  return result;
}

/** ISO 周数（1-53） */
export function isoWeekNumber(d: Date): number {
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // Thursday in current week determines the year
  target.setDate(target.getDate() + 4 - (target.getDay() || 7));
  const yearStart = new Date(target.getFullYear(), 0, 1);
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

// ──────────────────────────────────────────────────────────────────────────────
// 月视图网格
// ──────────────────────────────────────────────────────────────────────────────

/** 月视图单元格 */
export interface MonthCell {
  /** Date 对象（本地时区） */
  date: Date;
  /** YYYY-MM-DD */
  key: string;
  /** 是否属于当前月份（true=本月，false=上月/下月填充） */
  inMonth: boolean;
  /** 是否今天 */
  isToday: boolean;
  /** 是否周末（周六/日） */
  isWeekend: boolean;
  /** 落在该格的任务列表 */
  tasks: Task[];
}

/**
 * 生成当前月份的月历 6×7 = 42 格（含上月 / 下月填充）。
 *
 * - 第一列是周一（周一-周日）
 * - 任务按 dayKey 桶
 * - 周末列：isWeekend = true（用于样式高亮）
 */
export function buildMonthGrid(year: number, monthIdx: number, tasks: Task[]): MonthCell[] {
  const todayKey = dateKey(new Date());
  // 任务按 dayKey 桶
  const bucket = new Map<string, Task[]>();
  for (const t of tasks) {
    const k = taskDayKey(t);
    if (!k) continue;
    if (!bucket.has(k)) bucket.set(k, []);
    bucket.get(k)!.push(t);
  }

  // 本月第一天所在的"周首"（周一）
  const firstDow = firstDayOfMonthWeekday(year, monthIdx);
  const offset = firstDow === 0 ? -6 : 1 - firstDow;
  const start = new Date(year, monthIdx, 1 + offset);

  const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const k = dateKey(d);
    const dow = d.getDay();
    cells.push({
      date: d,
      key: k,
      inMonth: d.getMonth() === monthIdx,
      isToday: k === todayKey,
      isWeekend: dow === 0 || dow === 6,
      tasks: bucket.get(k) ?? [],
    });
  }
  return cells;
}

// ──────────────────────────────────────────────────────────────────────────────
// 年视图：4×3 网格 12 个月
// ──────────────────────────────────────────────────────────────────────────────

/** 年视图的每个月：小月历（不显示任务，KISS） */
export interface YearMonth {
  /** 月份 0-11 */
  monthIdx: number;
  /** 中文月份标签（"一月"） */
  label: string;
  /** 短月份标签（"1月"） */
  shortLabel: string;
  /** 该月的小月历 6×7 = 42 格 */
  cells: MonthCell[];
}

/** 生成某年 12 个月的小月历（用于年视图 4×3 网格） */
export function buildYearMonths(year: number, tasks: Task[]): YearMonth[] {
  const out: YearMonth[] = [];
  for (let m = 0; m < 12; m++) {
    out.push({
      monthIdx: m,
      label: MONTH_LABELS[m],
      shortLabel: `${m + 1}月`,
      cells: buildMonthGrid(year, m, tasks),
    });
  }
  return out;
}

// ──────────────────────────────────────────────────────────────────────────────
// 周视图：7 列 × 24 小时
// ──────────────────────────────────────────────────────────────────────────────

/** 周视图的一列（一天） */
export interface WeekColumn {
  /** Date（周一） */
  date: Date;
  /** YYYY-MM-DD */
  key: string;
  /** 中文周几（"周一"） */
  weekdayLabel: string;
  /** 是否今天 */
  isToday: boolean;
  /** 该天任务 */
  tasks: Task[];
}

/** 给定 weekStart（周一 00:00），返回 7 列周视图 */
export function buildWeekColumns(weekStart: Date, tasks: Task[]): WeekColumn[] {
  const todayKey = dateKey(new Date());
  const cols: WeekColumn[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const k = dateKey(d);
    // 取出落在这天的任务
    const dayTasks = tasks.filter((t) => taskDayKey(t) === k);
    // 有时间任务按时分排序
    dayTasks.sort((a, b) => {
      const ta = taskTimeKey(a);
      const tb = taskTimeKey(b);
      if (ta && tb) return ta.localeCompare(tb);
      if (ta) return -1; // 有时间在前
      if (tb) return 1;
      return 0;
    });
    cols.push({
      date: d,
      key: k,
      weekdayLabel: `周${WEEKDAY_LABELS[i]}`,
      isToday: k === todayKey,
      tasks: dayTasks,
    });
  }
  return cols;
}

// ──────────────────────────────────────────────────────────────────────────────
// 日程视图：按天分组
// ──────────────────────────────────────────────────────────────────────────────

/** 日程视图的一天分组 */
export interface AgendaDay {
  /** YYYY-MM-DD */
  key: string;
  /** Date 对象 */
  date: Date;
  /** 日（"6"） */
  dayOfMonth: string;
  /** 星期（"周三"） */
  weekdayLabel: string;
  /** 中文相对标签（"今天"/"明天"/"昨天"/null） */
  relativeLabel: string | null;
  /** 该天任务（按时间倒序，v2.6.13） */
  tasks: Task[];
}

/**
 * 把任务列表按天分组为日程列表。
 *
 * - 跳过无 dayKey 的任务
 * - v2.6.13 增强：按日期**倒序**（最新任务在前）+ 同日任务按时间**倒序**（最晚在前）
 * - 相对标签：今天 / 明天 / 昨天
 *
 * @returns AgendaDay[]（日期倒序 + 同日时间倒序）
 */
export function groupAgendaByDay(tasks: Task[]): AgendaDay[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = dateKey(today);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const tomorrowKey = dateKey(tomorrow);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = dateKey(yesterday);

  const bucket = new Map<string, Task[]>();
  for (const t of tasks) {
    const k = taskDayKey(t);
    if (!k) continue;
    if (!bucket.has(k)) bucket.set(k, []);
    bucket.get(k)!.push(t);
  }

  // v2.6.13：排序 — key 降序（最新在前）
  const sortedKeys = Array.from(bucket.keys()).sort().reverse();

  return sortedKeys.map((k) => {
    const [y, m, d] = k.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const dayTasks = bucket.get(k)!;
    // v2.6.13：排序 — 有时间在前（按时分降序，最晚在前），无时间在后
    dayTasks.sort((a, b) => {
      const ta = taskTimeKey(a);
      const tb = taskTimeKey(b);
      if (ta && tb) return tb.localeCompare(ta); // 倒序
      if (ta) return -1; // 有时间在前
      if (tb) return 1;
      return 0;
    });
    const dow = date.getDay();
    const weekdayLabel = `周${WEEKDAY_LABELS[(dow + 6) % 7]}`;
    let relativeLabel: string | null = null;
    if (k === todayKey) relativeLabel = "今天";
    else if (k === tomorrowKey) relativeLabel = "明天";
    else if (k === yesterdayKey) relativeLabel = "昨天";

    return {
      key: k,
      date,
      dayOfMonth: String(d),
      weekdayLabel,
      relativeLabel,
      tasks: dayTasks,
    };
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// 周一-Sun 数字工具（用于日程视图与年视图）
// ──────────────────────────────────────────────────────────────────────────────

/** Date → 中文星期几（"周一"/"周日"） */
export function cnWeekday(d: Date): string {
  const dow = d.getDay();
  return `周${WEEKDAY_LABELS[(dow + 6) % 7]}`;
}

/** Date → 中文月份（"9月"） */
export function cnMonth(d: Date): string {
  return `${d.getMonth() + 1}月`;
}

/** Date → 中文月份范围（"9月4日 - 9月10日"） */
export function cnMonthRange(start: Date, end: Date): string {
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    return `${cnMonth(start)}${start.getDate()}日 - ${end.getDate()}日`;
  }
  return `${cnMonth(start)}${start.getDate()}日 - ${cnMonth(end)}${end.getDate()}日`;
}
