/**
 * 日期工具（纯函数，供 Web 端单测与视图共用）
 *
 * 约定：
 * - 业务时间字符串有两种：本地 `YYYY-MM-DDTHH:mm`（桌面 TaskFormDialog 写入）
 *   与 ISO-8601（`...Z` / 带偏移）。
 * - 本地格式按本地时区解析，不做 UTC 转换；ISO 交给 `new Date`。
 */

function pad(n) {
  return String(n).padStart(2, "0");
}

/** 解析业务时间字符串为 Date；无效返回 null */
export function parseDate(value) {
  if (!value) return null;
  const s = String(value).trim();
  const m = s.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (m) {
    return new Date(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4] || 0),
      Number(m[5] || 0),
      Number(m[6] || 0),
    );
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

/** 本周一 00:00（周一为一周第一天） */
export function startOfWeek(date) {
  const d = startOfDay(date);
  const day = d.getDay(); // 0=周日
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  return d;
}

/** 本周日 23:59:59 */
export function endOfWeek(date) {
  const d = startOfWeek(date);
  d.setDate(d.getDate() + 6);
  return endOfDay(d);
}

export function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Date → `YYYY-MM-DDTHH:mm`（本地，用于 datetime-local） */
export function toDateTimeLocal(value) {
  const d = value instanceof Date ? value : parseDate(value);
  if (!d || Number.isNaN(d.getTime())) return "";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

/** datetime-local 的值原样保存（与桌面一致，保持本地时间字符串） */
export function fromDateTimeLocal(value) {
  return value ? String(value).slice(0, 16) : null;
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function weekdayLabel(date) {
  return WEEKDAYS[date.getDay()];
}

/** 今天 / 明天 / 昨天 / 周几 / M月D日 / YYYY年M月D日 */
export function formatDay(date, now = new Date()) {
  const d = startOfDay(date);
  const today = startOfDay(now);
  const diff = Math.round((d - today) / 86400000);
  if (diff === 0) return "今天";
  if (diff === 1) return "明天";
  if (diff === -1) return "昨天";
  if (diff > 1 && diff < 7) return WEEKDAYS[date.getDay()];
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

/** 截止时间展示：今天 18:00 / 明天 09:00 / 12月5日 */
export function formatDue(value, now = new Date()) {
  const d = parseDate(value);
  if (!d) return "";
  const hasTime = !(d.getHours() === 0 && d.getMinutes() === 0);
  const day = formatDay(d, now);
  return hasTime ? `${day} ${pad(d.getHours())}:${pad(d.getMinutes())}` : day;
}

/** 逾期天数（同日返回 0；未来返回 0） */
export function overdueDays(value, now = new Date()) {
  const d = parseDate(value);
  if (!d) return 0;
  const diff = Math.floor(
    (startOfDay(now).getTime() - startOfDay(d).getTime()) / 86400000,
  );
  return diff > 0 ? diff : 0;
}

/** 日期 + 问候（今天页顶部） */
export function todayLabel(now = new Date()) {
  return `${now.getMonth() + 1}月${now.getDate()}日 ${weekdayLabel(now)}`;
}

export function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 6) return "夜深了";
  if (h < 12) return "早上好";
  if (h < 14) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}
