// 复盘周期键与区间计算（纯函数，便于测试）

/**
 * ISO 周编号：返回形如 `2026-W28` 的字符串
 *
 * 实现参考 ISO-8601：周一为一周第一天，含该年第一个星期四的那一周为第 1 周。
 *
 * @param date Date 对象（默认今天）
 */
export function isoWeekKey(date: Date = new Date()): string {
  // 拷贝到 UTC 0 点附近（避免时区对周编号的影响）
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  // 周一为一周第一天：把周日(0) 映射为 7
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/** 形如 `2026-07-08` 的日键 */
export function dailyKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 形如 `2026-07` 的月键 */
export function monthlyKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** 形如 `2026` 的年键 */
export function yearlyKey(date: Date = new Date()): string {
  return String(date.getFullYear());
}

/**
 * 给出 ISO 周的起止日期（周一 → 周日），返回 `{ start, end }` 形如 `YYYY-MM-DD`
 *
 * @param periodKey `2026-W28`
 */
export function isoWeekRange(periodKey: string): { start: string; end: string } {
  const m = /^(\d{4})-W(\d{2})$/.exec(periodKey);
  if (!m) {
    return { start: periodKey, end: periodKey };
  }
  const year = parseInt(m[1], 10);
  const week = parseInt(m[2], 10);
  // ISO 周 → 该周周四（最简便的算法锚点）
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const week1Mon = new Date(jan4);
  week1Mon.setUTCDate(jan4.getUTCDate() - jan4Day + 1);
  const weekMon = new Date(week1Mon);
  weekMon.setUTCDate(week1Mon.getUTCDate() + (week - 1) * 7);
  const weekSun = new Date(weekMon);
  weekSun.setUTCDate(weekMon.getUTCDate() + 6);
  return {
    start: dailyKey(new Date(weekMon.getUTCFullYear(), weekMon.getUTCMonth(), weekMon.getUTCDate())),
    end: dailyKey(new Date(weekSun.getUTCFullYear(), weekSun.getUTCMonth(), weekSun.getUTCDate())),
  };
}

/** 月的起止 `YYYY-MM-01` → `YYYY-MM-最后一天` */
export function monthRange(periodKey: string): { start: string; end: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(periodKey);
  if (!m) return { start: periodKey, end: periodKey };
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10); // 1-12
  const lastDay = new Date(year, month, 0).getDate(); // 0 号 = 上月最后一天
  return {
    start: `${m[1]}-${m[2]}-01`,
    end: `${m[1]}-${m[2]}-${String(lastDay).padStart(2, "0")}`,
  };
}

/** 年的起止 `YYYY-01-01` → `YYYY-12-31` */
export function yearRange(periodKey: string): { start: string; end: string } {
  if (!/^\d{4}$/.test(periodKey)) return { start: periodKey, end: periodKey };
  return { start: `${periodKey}-01-01`, end: `${periodKey}-12-31` };
}

/**
 * 根据 review_type 派生 period_key
 *
 * @param reviewType daily / weekly / monthly / yearly
 * @param date 基准日期（默认今天）
 */
export function periodKeyFor(reviewType: string, date: Date = new Date()): string {
  switch (reviewType) {
    case "daily":
      return dailyKey(date);
    case "weekly":
      return isoWeekKey(date);
    case "monthly":
      return monthlyKey(date);
    case "yearly":
      return yearlyKey(date);
    default:
      return dailyKey(date);
  }
}

/**
 * 根据 review_type + period_key 计算起止日期
 */
export function periodRangeFor(
  reviewType: string,
  periodKey: string,
): { start: string; end: string } {
  switch (reviewType) {
    case "daily":
      return { start: periodKey, end: periodKey };
    case "weekly":
      return isoWeekRange(periodKey);
    case "monthly":
      return monthRange(periodKey);
    case "yearly":
      return yearRange(periodKey);
    default:
      return { start: periodKey, end: periodKey };
  }
}
