/**
 * 格式化函数单元测试
 * 覆盖 src/lib/format.ts 的所有导出
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatRelativeTime,
  formatCurrency,
  isOverdue,
  isToday,
  todayLocalDate,
  PROJECT_TYPE_LABELS,
  PROJECT_PHASE_LABELS,
  TASK_STATUS_LABELS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
} from "@/lib/format";

describe("formatDate", () => {
  it("returns — for null/undefined/empty", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined)).toBe("—");
    expect(formatDate("")).toBe("—");
  });

  it("formats ISO date to zh-CN yyyy-MM-dd", () => {
    const result = formatDate("2026-07-07T10:00:00Z");
    // 兼容时区：只校验格式
    expect(result).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
  });

  it("returns original string if invalid", () => {
    expect(formatDate("not-a-date")).toBe("not-a-date");
  });
});

describe("formatDateTime", () => {
  it("returns — for null/undefined", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime(undefined)).toBe("—");
  });

  it("formats ISO datetime to zh-CN MM-dd HH:mm", () => {
    const result = formatDateTime("2026-07-07T10:30:00Z");
    expect(result).toMatch(/^\d{2}\/\d{2} \d{2}:\d{2}$/);
  });
});

describe("formatRelativeTime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-07T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns empty for null/undefined", () => {
    expect(formatRelativeTime(null)).toBe("");
    expect(formatRelativeTime(undefined)).toBe("");
  });

  it("returns 刚刚 for < 60s", () => {
    const now = new Date().toISOString();
    expect(formatRelativeTime(now)).toBe("刚刚");
  });

  it("returns N 分钟前 for past 1-60 min", () => {
    const past = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    expect(formatRelativeTime(past)).toBe("5 分钟前");
  });

  it("returns N 小时后 for future 1-24h", () => {
    const future = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
    expect(formatRelativeTime(future)).toBe("3 小时后");
  });

  it("returns N 天前 for past days", () => {
    const past = new Date(Date.now() - 2 * 86400 * 1000).toISOString();
    expect(formatRelativeTime(past)).toBe("2 天前");
  });
});

describe("formatCurrency", () => {
  it("returns — for null/undefined", () => {
    expect(formatCurrency(null)).toBe("—");
    expect(formatCurrency(undefined)).toBe("—");
  });

  it("formats number with ¥ prefix and 2 decimals", () => {
    expect(formatCurrency(1234.5)).toBe("¥1,234.50");
    expect(formatCurrency(0)).toBe("¥0.00");
    expect(formatCurrency(1000000)).toBe("¥1,000,000.00");
  });
});

describe("isOverdue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-07T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns false for null/undefined", () => {
    expect(isOverdue(null)).toBe(false);
    expect(isOverdue(undefined)).toBe(false);
  });

  it("returns true for past date", () => {
    expect(isOverdue("2026-07-06T00:00:00Z")).toBe(true);
  });

  it("returns false for future date", () => {
    expect(isOverdue("2026-07-08T00:00:00Z")).toBe(false);
  });
});

describe("isToday", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-07T15:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns false for null/undefined", () => {
    expect(isToday(null)).toBe(false);
    expect(isToday(undefined)).toBe(false);
  });

  it("returns true for today", () => {
    expect(isToday("2026-07-07T01:00:00Z")).toBe(true);
  });

  it("returns false for yesterday", () => {
    expect(isToday("2026-07-06T15:00:00Z")).toBe(false);
  });
});

describe("todayLocalDate", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-07T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns YYYY-MM-DD", () => {
    // 时区影响：用正则匹配
    expect(todayLocalDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("label maps", () => {
  it("PROJECT_TYPE_LABELS has 4 entries", () => {
    expect(Object.keys(PROJECT_TYPE_LABELS)).toHaveLength(4);
    expect(PROJECT_TYPE_LABELS.green).toBe("绿建评价");
    expect(PROJECT_TYPE_LABELS.sponge).toBe("海绵城市");
  });

  it("PROJECT_PHASE_LABELS has 5 entries", () => {
    expect(Object.keys(PROJECT_PHASE_LABELS)).toHaveLength(5);
    expect(PROJECT_PHASE_LABELS.pre_consult).toBe("前期咨询");
  });

  it("TASK_STATUS_LABELS has 4 entries", () => {
    expect(Object.keys(TASK_STATUS_LABELS)).toHaveLength(4);
    expect(TASK_STATUS_LABELS.todo).toBe("待办");
  });

  it("PRIORITY_LABELS covers 0-3", () => {
    expect(PRIORITY_LABELS[0]).toBe("P0 紧急");
    expect(PRIORITY_LABELS[3]).toBe("P3 低");
  });

  it("PRIORITY_COLORS has hex values", () => {
    expect(PRIORITY_COLORS[0]).toMatch(/^#[0-9A-F]{6}$/i);
  });
});
