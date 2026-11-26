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
 * **v2.6.16 增强**：支持 `started_at` 兜底。
 *
 * 解析规则（按优先级）：
 * 1. `due_date` 含 T 部分（即 ISO8601 带时间），提取 HH:mm
 * 2. 否则 `due_date` 是"全天"或 null，回退到 `started_at` 含 T 部分
 * 3. 否则 null —— 表示"全天任务"，周视图放顶部，日程视图不显示时间
 *
 * 兼容的 due_date / started_at 格式：
 * - `"2026-07-15T14:44:00.000Z"`（带 Z / UTC）→ 转本地时区读取
 * - `"2026-07-15T14:44:00+08:00"`（带时区偏移）→ 按 ISO 8601 解析
 * - `"2026-07-15T14:44:00"`（无 Z，本地时间）→ 直接读取
 * - `"2026-07-15T14:44"`（datetime-local 短格式）→ 直接读取
 *
 * **为什么需要 started_at 兜底（v2.6.16 用户需求）**：
 * - 步骤1修复后，**未填开始时间时 started_at 默认 = 创建时间 = 本地系统时间**
 * - 但用户经常**只填开始时间、不填截止时间**（按开始时间规划日程）
 * - 旧逻辑只查 due_date，会把"开始 14:44"的任务归到"全天"区域（顶部 32px）
 *   用户在周视图里看不到 14:44 这个时间槽的任务
 * - **修复后**：due_date 是全天时，回退到 started_at 的时间，让任务正确显示
 *
 * @returns "HH:mm" 字符串；无时间或无效日期返回 null
 */
export function taskTimeKey(t: Task): string | null {
  // 1. due_date 含 T（带时间）→ 优先用它
  if (t.due_date && t.due_date.includes("T")) {
    return extractHhmm(t.due_date);
  }
  // 2. 兜底：started_at 含 T（带时间）→ 解决"只填开始时间"的场景
  if (t.started_at && t.started_at.includes("T")) {
    return extractHhmm(t.started_at);
  }
  return null;
}

/** 从 ISO 字符串提取本地时区的 HH:mm */
function extractHhmm(iso: string): string | null {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * 任意 ISO 时间字符串 → "YYYY-MM-DDTHH:mm"（本地时区，datetime-local 格式）
 *
 * **v2.6.15 关键修复**：用于编辑模式下填入 `<input type="datetime-local">`。
 *
 * 问题：
 * - v2.6.13 之前，旧代码用 `new Date(dueDate).toISOString()` 写入数据库。
 *   对于 +08:00 时区用户输入 14:44 的本地时间，存进数据库的是
 *   `"2026-07-15T06:44:00.000Z"`（UTC 字符串）。
 * - 读取时 `new Date("Z").getHours()` 转本地时区得到 14:44，**周视图显示正确**。
 * - 但 v2.6.13 的 useEffect 用了 `task.due_date.slice(0, 16)` → `"2026-07-15T06:44"`,
 *   把这个字符串填进 `<input type="datetime-local">`，**datetime-local 把它当作本地时间**，
 *   **显示成 06:44（凌晨）**。这就是用户反馈"凌晨两点多"的根因。
 *
 * 解决：用 `new Date().toLocaleString` 风格的转换，**先转 Date 再格式化为本地时间字符串**，
 * 这样无论数据库里存的是 `"...Z"`（UTC）还是 `"..."`（本地），都正确显示**用户当时输入的时间**。
 *
 * @param iso - 任意 ISO8601 字符串（可带 Z / 时区偏移 / 短格式）
 * @returns `YYYY-MM-DDTHH:mm` 格式（本地时区，datetime-local 接受的格式）
 */
export function toLocalDateTimeInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day}T${hh}:${mm}`;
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
 *
 * **v2.30.9**：`today` 允许注入（默认当前本地时间）。
 * 视图从 `useToday()` 传入同一基准，应用长期不关闭也能在跨天后重新计算 `isToday`，
 * 不再把「今天」固化在组件挂载时的快照里。
 *
 * @param today 「今天」基准（用于判定 isToday）；默认 `new Date()`
 */
export function buildMonthGrid(
  year: number,
  monthIdx: number,
  tasks: Task[],
  today: Date = new Date(),
): MonthCell[] {
  const todayKey = dateKey(today);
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

/**
 * 生成某年 12 个月的小月历（用于年视图 4×3 网格）
 *
 * @param today 「今天」基准（透传给 buildMonthGrid，v2.30.9 起由 useToday 注入）
 */
export function buildYearMonths(
  year: number,
  tasks: Task[],
  today: Date = new Date(),
): YearMonth[] {
  const out: YearMonth[] = [];
  for (let m = 0; m < 12; m++) {
    out.push({
      monthIdx: m,
      label: MONTH_LABELS[m],
      shortLabel: `${m + 1}月`,
      cells: buildMonthGrid(year, m, tasks, today),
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

/**
 * 给定 weekStart（周一 00:00），返回 7 列周视图
 *
 * @param today 「今天」基准（用于判定 isToday）；默认 `new Date()`，v2.30.9 起由 useToday 注入
 */
export function buildWeekColumns(
  weekStart: Date,
  tasks: Task[],
  today: Date = new Date(),
): WeekColumn[] {
  const todayKey = dateKey(today);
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
// 周视图：15 段时间轴（v2.6.15，参考滴答清单）
// ──────────────────────────────────────────────────────────────────────────────

/** 周视图时间轴的一个时段 */
export interface WeekTimeSlot {
  /** 起始小时（0-23） */
  startHour: number;
  /** 起始分钟（0-59），用于非整点开始（如 0:00-7:00 这种合并段是 0:00 开始） */
  startMinute: number;
  /** 结束小时（0-24，24 表示次日 00:00） */
  endHour: number;
  /** 结束分钟（0-59） */
  endMinute: number;
  /** 左侧时间轴显示标签 */
  label: string;
  /** 该时段占多少行（用于右侧 7 列任务块的行高，KISS：每行等高） */
  rowCount: number;
}

/**
 * 周视图 15 段时间轴定义（v2.6.15，参考滴答清单截图 `20260714_周视图.png`）
 *
 * 设计：
 * - 夜间（00:00-07:00，7 小时）合并为 1 行，左侧标签 "00:00-07:00"
 * - 08:00 / 09:00 / 10:00 / 11:00：上午 4 行
 * - 正午（12:00）：单独 1 行（视觉区分午饭时段）
 * - 13:00 - 20:00：下午 8 行
 * - 夜间（21:00-00:00，3 小时）合并为 1 行，左侧标签 "21:00-00:00"
 * - 共 15 行时段
 *
 * rowCount 设计：
 * - 合并段（0-7、21-24）每段占 1 行（视觉压缩，不按小时数等比分配）
 * - 单小时段（08-11、正午、13-20）每段占 1 行
 * - 这种"所有时段统一 1 行"的设计让任务块高度与时段高度直接对应：
 *   默认 1 小时任务 = 1 行高
 *   30 分钟任务 = 0.5 行高
 *   2 小时任务 = 2 行高（跨行）
 */
export const WEEK_TIME_SLOTS: readonly WeekTimeSlot[] = Object.freeze([
  { startHour: 0, startMinute: 0, endHour: 7, endMinute: 0, label: "00:00-07:00", rowCount: 1 },
  { startHour: 8, startMinute: 0, endHour: 9, endMinute: 0, label: "08:00", rowCount: 1 },
  { startHour: 9, startMinute: 0, endHour: 10, endMinute: 0, label: "09:00", rowCount: 1 },
  { startHour: 10, startMinute: 0, endHour: 11, endMinute: 0, label: "10:00", rowCount: 1 },
  { startHour: 11, startMinute: 0, endHour: 12, endMinute: 0, label: "11:00", rowCount: 1 },
  { startHour: 12, startMinute: 0, endHour: 13, endMinute: 0, label: "正午", rowCount: 1 },
  { startHour: 13, startMinute: 0, endHour: 14, endMinute: 0, label: "13:00", rowCount: 1 },
  { startHour: 14, startMinute: 0, endHour: 15, endMinute: 0, label: "14:00", rowCount: 1 },
  { startHour: 15, startMinute: 0, endHour: 16, endMinute: 0, label: "15:00", rowCount: 1 },
  { startHour: 16, startMinute: 0, endHour: 17, endMinute: 0, label: "16:00", rowCount: 1 },
  { startHour: 17, startMinute: 0, endHour: 18, endMinute: 0, label: "17:00", rowCount: 1 },
  { startHour: 18, startMinute: 0, endHour: 19, endMinute: 0, label: "18:00", rowCount: 1 },
  { startHour: 19, startMinute: 0, endHour: 20, endMinute: 0, label: "19:00", rowCount: 1 },
  { startHour: 20, startMinute: 0, endHour: 21, endMinute: 0, label: "20:00", rowCount: 1 },
  { startHour: 21, startMinute: 0, endHour: 24, endMinute: 0, label: "21:00-00:00", rowCount: 1 },
]);

/**
 * 把 24 小时映射到 WEEK_TIME_SLOTS 的时段索引（用于把 taskTimeKey 解析的 HH:mm
 * 转换为 slot index + slot 内偏移）。
 *
 * 注意：合并段（00-07、21-24）虽然 startHour..endHour 跨多个小时，但在视觉上
 * 只占 1 行。所以 startHour=4 的任务也属于 0-7 那个合并段，top 偏移 = 0
 * （合并段内不再做内部分位映射，KISS 简化）。
 *
 * @returns 找不到则返回 -1
 */
export function hourToSlotIndex(hour: number): number {
  if (hour >= 0 && hour < 7) return 0;        // 00:00-07:00
  if (hour === 7) return -1;                  // 7 点不在 15 段内（合并到前一合并段？设计为跳过）
  if (hour === 8) return 1;
  if (hour === 9) return 2;
  if (hour === 10) return 3;
  if (hour === 11) return 4;
  if (hour === 12) return 5;                  // 正午
  if (hour === 13) return 6;
  if (hour === 14) return 7;
  if (hour === 15) return 8;
  if (hour === 16) return 9;
  if (hour === 17) return 10;
  if (hour === 18) return 11;
  if (hour === 19) return 12;
  if (hour === 20) return 13;
  if (hour >= 21 && hour < 24) return 14;    // 21:00-00:00
  return -1;
}

/**
 * 给定 HH:mm 字符串，转换为 WEEK_TIME_SLOTS 的 slot index + 该 slot 内的垂直偏移
 *
 * @param hhmm - "HH:mm" 字符串
 * @returns 找不到则返回 null
 */
export function hhmmToSlot(hhmm: string | null): { slotIdx: number; minuteOffset: number } | null {
  if (!hhmm) return null;
  const [hhStr, mmStr] = hhmm.split(":");
  const hh = parseInt(hhStr, 10);
  const mm = parseInt(mmStr, 10);
  if (isNaN(hh) || isNaN(mm)) return null;
  const slotIdx = hourToSlotIndex(hh);
  if (slotIdx < 0) return null;
  const slot = WEEK_TIME_SLOTS[slotIdx];
  // 该 slot 内的分钟偏移（用于把任务块精确放在该 slot 内的某个位置）
  const minutesIntoSlot = (hh - slot.startHour) * 60 + (mm - slot.startMinute);
  return { slotIdx, minuteOffset: minutesIntoSlot };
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
 * **v2.30.9**：`today` 允许注入（默认当前本地时间），由日程视图的 `useToday()` 传入，
 * 保证「今天」标签在跨天 / 休眠唤醒后自动校准。
 *
 * @returns AgendaDay[]（日期倒序 + 同日时间倒序）
 */
export function groupAgendaByDay(tasks: Task[], today: Date = new Date()): AgendaDay[] {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = dateKey(base);
  const tomorrow = new Date(base);
  tomorrow.setDate(base.getDate() + 1);
  const tomorrowKey = dateKey(tomorrow);
  const yesterday = new Date(base);
  yesterday.setDate(base.getDate() - 1);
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

/**
 * 周视图一行最大显示任务数（v2.6.18 新增）
 *
 * **设计依据**：与月视图 `MAX_TASKS_PER_CELL = 3` 保持一致
 * - 同小时 1-3 个任务 → 全部显示，每行 ≈ SLOT_HEIGHT / 3
 * - 同小时 ≥ 4 个任务 → 前 3 个显示 + 第 4 行显示 `+N` 提示
 */
export const MAX_WEEK_TASKS_PER_SLOT = 3;

/**
 * 周视图任务块定位信息（v2.6.17 新增 / v2.6.18 重构：行优先 + +N）
 *
 * 用于"同一小时多任务垂直堆叠 + 超出显示 +N"渲染：
 * - `rowInSlot` / `totalRows`：该任务在所在 slot 内的纵向行号 + 该 slot 占用的行数
 *   - `totalRows` 始终为 `MAX_WEEK_TASKS_PER_SLOT`（3）除非有 `hiddenCount` 才 +1（4）
 * - `hiddenCount`：因超出 `MAX_WEEK_TASKS_PER_SLOT` 而被隐藏的任务数；
 *   调用方在 `rowInSlot === 0` 的任务下方绘制 `+hiddenCount` 提示
 */
export interface WeekTaskLayout {
  task: Task;
  /** 任务时间 "HH:mm" */
  time: string;
  /** 所在 slot 索引（0-14） */
  slotIdx: number;
  /** 任务块 top 偏移（像素），相对所在列的"15 段时间轴"容器 */
  topOffset: number;
  /** 任务块高度（像素） */
  taskHeight: number;
  /** 在所在 slot 内的纵向行号（0-indexed，0..totalRows-1） */
  rowInSlot: number;
  /** 所在 slot 占用的总行数（3 或 4） */
  totalRows: number;
  /** 因超出 MAX_WEEK_TASKS_PER_SLOT 而被隐藏的任务数（同 slot 所有 visible 任务的值相同） */
  hiddenCount: number;
}

/**
 * 给定一列的有时间任务列表，计算每个任务在周视图里的定位（v2.6.17 新增 / v2.6.18 重构）
 *
 * **行优先布局（v2.6.18 重构）**：
 * - 把所有任务按 `taskTimeKey` 映射到 slot（用 `hhmmToSlot`）
 * - **同 slot 的任务**视为一个分组，组内**垂直堆叠**到 `MAX_WEEK_TASKS_PER_SLOT`（3）行
 * - 超出 3 个的任务**不返回**（组件根据 `hiddenCount` 渲染 `+N` 提示）
 * - 视觉上每个任务块 top = `slotIdx * slotHeight + rowInSlot * rowHeight`
 *   - `rowHeight = slotHeight / 3`（3 行时）或 `slotHeight / 4`（3 任务 + 1 +N 时）
 * - **不同 slot 的任务**纵向不重叠（slot 内 rowInSlot 不同 → top 不同），无需处理
 *
 * **组内排序**：按 `startMinutes` 升序；同 startMinutes 时按 `task.id` 字典序升序（稳定）。
 * 这样 `task.id` 相同前缀的多个任务会按 ID 自然排序，渲染顺序可预测。
 *
 * @param tasks 有时间任务列表（建议先用 `taskTimeKey` 过滤掉全天任务）
 * @param slotHeight 每个 slot 的行高（像素），与 CalendarWeekView 的 SLOT_HEIGHT 一致
 * @param defaultDurationMinutes 单个任务的默认时长（分钟），用于计算 height。默认 60。
 * @returns WeekTaskLayout[]，按 (slotIdx, rowInSlot) 升序（最多 `MAX_WEEK_TASKS_PER_SLOT` 个/slot）
 */
export function layoutWeekTasks(
  tasks: Task[],
  slotHeight: number,
  defaultDurationMinutes: number = 60,
): WeekTaskLayout[] {
  type Item = {
    task: Task;
    time: string;
    slotIdx: number;
    minuteOffset: number;
    startMinutes: number;
  };

  // 1. 把任务分桶到 slot
  const bySlot = new Map<number, Item[]>();
  for (const t of tasks) {
    const time = taskTimeKey(t);
    if (!time) continue;
    const slotInfo = hhmmToSlot(time);
    if (!slotInfo) continue;
    const [hhStr, mmStr] = time.split(":");
    const startMinutes = parseInt(hhStr, 10) * 60 + parseInt(mmStr, 10);
    const item: Item = {
      task: t,
      time,
      slotIdx: slotInfo.slotIdx,
      minuteOffset: slotInfo.minuteOffset,
      startMinutes,
    };
    const list = bySlot.get(slotInfo.slotIdx) ?? [];
    list.push(item);
    bySlot.set(slotInfo.slotIdx, list);
  }

  // 2. 每个 slot 内部排序（startMinutes 升序 → task.id 升序）并生成布局
  const out: WeekTaskLayout[] = [];
  for (const [slotIdx, items] of bySlot) {
    items.sort((a, b) => {
      if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
      return a.task.id.localeCompare(b.task.id);
    });
    // v2.6.18：仅保留前 MAX_WEEK_TASKS_PER_SLOT 个，超出部分计入 hiddenCount
    const visibleItems = items.slice(0, MAX_WEEK_TASKS_PER_SLOT);
    const hiddenCount = items.length - visibleItems.length;
    // totalRows：3 个任务时 = 3；有 +N 时 = 4（给 "+N" 提示留 1 行）
    const totalRows = hiddenCount > 0 ? MAX_WEEK_TASKS_PER_SLOT + 1 : MAX_WEEK_TASKS_PER_SLOT;
    // rowHeight = slotHeight / totalRows，3 行时每行 ≈ 56/3 ≈ 18.67，4 行时 ≈ 14
    const rowHeight = slotHeight / totalRows;
    // v2.6.18 重构：同 slot 任务**垂直堆叠**到 rowHeight 行高
    // - top = slotIdx * slotHeight + rowInSlot * rowHeight
    // - 不再依赖 minuteRatio（v2.6.17 横向并排时的小幅偏移在垂直堆叠下意义不大）
    visibleItems.forEach((item, idx) => {
      const topOffset = slotIdx * slotHeight + idx * rowHeight;
      const taskHeight = rowHeight - 2; // 减 2px 间隙（上下各 1px）
      out.push({
        task: item.task,
        time: item.time,
        slotIdx,
        topOffset,
        taskHeight,
        rowInSlot: idx,
        totalRows,
        hiddenCount,
      });
    });
  }

  return out;
}

/**
 * 给定 Date → 中文星期几（"周一"/"周日"） */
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
