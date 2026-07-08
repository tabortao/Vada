// 报告相关纯函数：占位符渲染 / 周期键生成

/**
 * 替换模板中的 `{{key}}` 占位符
 *
 * - `values` 中缺失的 key 保留原样
 * - 非字符串值调用 `String(value)` 序列化
 *
 * @example
 * renderTemplate("# {{项目名称}}", { 项目名称: "Vada" })  // "# Vada"
 */
export function renderTemplate(
  template: string,
  values: Record<string, string | number | boolean | null | undefined>,
): string {
  let out = template;
  for (const [k, v] of Object.entries(values)) {
    const token = `{{${k}}}`;
    const val = v == null ? "" : String(v);
    out = out.split(token).join(val);
  }
  return out;
}

/**
 * 提取模板中所有 `{{key}}` 占位符 key（去重，保持出现顺序）
 */
export function extractPlaceholderKeys(template: string): string[] {
  const re = /\{\{([^}]+)\}\}/g;
  const seen = new Set<string>();
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(template)) !== null) {
    const key = m[1].trim();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

/** 周报的 period_key（ISO 周）：`2026-W28` */
export function weeklyPeriodKey(date: Date = new Date()): string {
  return isoWeekKey(date);
}

/** 月报的 period_key：`2026-07` */
export function monthlyPeriodKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** 年报的 period_key：`2026` */
export function yearlyPeriodKey(date: Date = new Date()): string {
  return String(date.getFullYear());
}

/**
 * 根据报告类型 + 基准日期计算 period_start / period_end
 */
export function reportPeriodRange(
  reportType: string,
  date: Date = new Date(),
): { start: string; end: string } {
  switch (reportType) {
    case "weekly":
      return isoWeekRangeFromDate(date);
    case "monthly":
      return monthRangeFromDate(date);
    case "yearly":
      return yearRangeFromDate(date);
    default:
      // 临时 / 风险扫描：默认取最近 7 天
      return last7DaysRange(date);
  }
}

/** ISO 周：返回该周周一到周日的 YYYY-MM-DD */
function isoWeekRangeFromDate(date: Date): { start: string; end: string } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  const mon = new Date(d);
  mon.setUTCDate(d.getUTCDate() - (day - 1));
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);
  return {
    start: formatDate(mon),
    end: formatDate(sun),
  };
}

/** 月：YYYY-MM-01 → YYYY-MM-最后一天 */
function monthRangeFromDate(date: Date): { start: string; end: string } {
  const y = date.getFullYear();
  const m = date.getMonth(); // 0-11
  const last = new Date(y, m + 1, 0).getDate();
  return {
    start: `${y}-${String(m + 1).padStart(2, "0")}-01`,
    end: `${y}-${String(m + 1).padStart(2, "0")}-${String(last).padStart(2, "0")}`,
  };
}

/** 年：YYYY-01-01 → YYYY-12-31 */
function yearRangeFromDate(date: Date): { start: string; end: string } {
  const y = date.getFullYear();
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

/** 最近 7 天：today - 6 → today */
function last7DaysRange(date: Date): { start: string; end: string } {
  const end = new Date(date);
  const start = new Date(date);
  start.setDate(start.getDate() - 6);
  return { start: formatDate(start), end: formatDate(end) };
}

/** ISO 周编号（用于周报默认键）：`2026-W28` */
function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/** 形如 `2026-07-08` 的日期字符串 */
function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
