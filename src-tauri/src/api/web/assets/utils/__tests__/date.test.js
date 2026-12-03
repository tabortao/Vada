import { describe, expect, it } from "vitest";
import {
  endOfWeek,
  formatDue,
  fromDateTimeLocal,
  isSameDay,
  overdueDays,
  parseDate,
  startOfWeek,
  toDateTimeLocal,
} from "../date.js";

const NOW = new Date(2026, 11, 3, 10, 0, 0); // 2026-12-03 周四 10:00

describe("parseDate", () => {
  it("本地格式按本地时区解析", () => {
    const d = parseDate("2026-12-03T18:00");
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(3);
    expect(d.getHours()).toBe(18);
  });

  it("ISO 字符串走标准解析", () => {
    expect(parseDate("2026-12-03T10:00:00Z").toISOString()).toBe("2026-12-03T10:00:00.000Z");
  });

  it("空值与非法值返回 null", () => {
    expect(parseDate("")).toBeNull();
    expect(parseDate(null)).toBeNull();
    expect(parseDate("not-a-date")).toBeNull();
  });
});

describe("datetime-local 互转", () => {
  it("toDateTimeLocal 输出不带秒的本地格式", () => {
    expect(toDateTimeLocal(new Date(2026, 11, 3, 18, 5))).toBe("2026-12-03T18:05");
  });

  it("fromDateTimeLocal 截断到分钟且保持本地字符串", () => {
    expect(fromDateTimeLocal("2026-12-03T18:05:30")).toBe("2026-12-03T18:05");
    expect(fromDateTimeLocal("")).toBeNull();
  });
});

describe("周范围（周一到周日）", () => {
  it("startOfWeek 返回周一 00:00", () => {
    const monday = startOfWeek(NOW);
    expect(monday.getDay()).toBe(1);
    expect(monday.getDate()).toBe(30);
    expect(monday.getMonth()).toBe(10);
  });

  it("endOfWeek 返回周日 23:59:59", () => {
    const sunday = endOfWeek(NOW);
    expect(sunday.getDay()).toBe(0);
    expect(sunday.getDate()).toBe(6);
    expect(sunday.getHours()).toBe(23);
  });

  it("isSameDay 只比较年月日", () => {
    expect(isSameDay(new Date(2026, 11, 3, 1), new Date(2026, 11, 3, 23))).toBe(true);
    expect(isSameDay(new Date(2026, 11, 3), new Date(2026, 11, 4))).toBe(false);
  });
});

describe("formatDue", () => {
  it("今天 / 明天 / 其他日期", () => {
    expect(formatDue("2026-12-03T18:00", NOW)).toBe("今天 18:00");
    expect(formatDue("2026-12-04T09:00", NOW)).toBe("明天 09:00");
    expect(formatDue("2026-12-20T00:00", NOW)).toBe("12月20日");
  });

  it("无值返回空字符串", () => {
    expect(formatDue(null, NOW)).toBe("");
  });
});

describe("overdueDays", () => {
  it("逾期按自然日计算，未来为 0", () => {
    expect(overdueDays("2026-12-01T18:00", NOW)).toBe(2);
    expect(overdueDays("2026-12-03T08:00", NOW)).toBe(0);
    expect(overdueDays("2026-12-05T08:00", NOW)).toBe(0);
  });
});
