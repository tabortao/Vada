// 复盘周期键 / 区间工具测试

import { describe, expect, it } from "vitest";

import {
  dailyKey,
  isoWeekKey,
  isoWeekRange,
  monthRange,
  monthlyKey,
  periodKeyFor,
  periodRangeFor,
  yearlyKey,
  yearRange,
} from "@/lib/review";

describe("dailyKey", () => {
  it("formats date as YYYY-MM-DD with zero padding", () => {
    expect(dailyKey(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(dailyKey(new Date(2026, 11, 31))).toBe("2026-12-31");
  });
});

describe("monthlyKey", () => {
  it("returns YYYY-MM with zero padding", () => {
    expect(monthlyKey(new Date(2026, 0, 1))).toBe("2026-01");
    expect(monthlyKey(new Date(2026, 8, 15))).toBe("2026-09");
  });
});

describe("yearlyKey", () => {
  it("returns 4-digit year", () => {
    expect(yearlyKey(new Date(2026, 5, 1))).toBe("2026");
  });
});

describe("isoWeekKey", () => {
  it("returns YYYY-Www for known dates", () => {
    // 2026-01-01 是周四
    expect(isoWeekKey(new Date(2026, 0, 1))).toBe("2026-W01");
    // 2026-07-08 是周三，应在 2026-W28
    expect(isoWeekKey(new Date(2026, 6, 8))).toBe("2026-W28");
  });

  it("handles year boundary (Jan 1 falling into previous year's last week)", () => {
    // 2025-01-01 是周三，落在 2025-W01
    expect(isoWeekKey(new Date(2025, 0, 1))).toBe("2025-W01");
    // 2024-12-30 周一，应在 2025-W01（ISO 规则：含首个周四的那周为 W1）
    expect(isoWeekKey(new Date(2024, 11, 30))).toBe("2025-W01");
  });
});

describe("isoWeekRange", () => {
  it("returns Monday-Sunday for ISO week", () => {
    const r = isoWeekRange("2026-W28");
    expect(r.start).toBe("2026-07-06"); // 周一
    expect(r.end).toBe("2026-07-12"); // 周日
  });

  it("handles invalid keys gracefully", () => {
    expect(isoWeekRange("not-a-week")).toEqual({
      start: "not-a-week",
      end: "not-a-week",
    });
  });
});

describe("monthRange", () => {
  it("returns first day and last day of month", () => {
    expect(monthRange("2026-02")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(monthRange("2024-02")).toEqual({ start: "2024-02-01", end: "2024-02-29" });
    expect(monthRange("2026-07")).toEqual({ start: "2026-07-01", end: "2026-07-31" });
  });
});

describe("yearRange", () => {
  it("returns Jan 1 to Dec 31", () => {
    expect(yearRange("2026")).toEqual({ start: "2026-01-01", end: "2026-12-31" });
  });

  it("handles invalid keys", () => {
    expect(yearRange("abc")).toEqual({ start: "abc", end: "abc" });
  });
});

describe("periodKeyFor", () => {
  it("dispatches by review type", () => {
    const d = new Date(2026, 6, 8); // 2026-07-08 周三
    expect(periodKeyFor("daily", d)).toBe("2026-07-08");
    expect(periodKeyFor("weekly", d)).toBe("2026-W28");
    expect(periodKeyFor("monthly", d)).toBe("2026-07");
    expect(periodKeyFor("yearly", d)).toBe("2026");
  });

  it("falls back to daily key for unknown type", () => {
    const d = new Date(2026, 6, 8);
    expect(periodKeyFor("unknown", d)).toBe("2026-07-08");
  });
});

describe("periodRangeFor", () => {
  it("returns start == end for daily", () => {
    expect(periodRangeFor("daily", "2026-07-08")).toEqual({
      start: "2026-07-08",
      end: "2026-07-08",
    });
  });

  it("dispatches to weekly / monthly / yearly ranges", () => {
    expect(periodRangeFor("weekly", "2026-W28")).toEqual({
      start: "2026-07-06",
      end: "2026-07-12",
    });
    expect(periodRangeFor("monthly", "2026-02")).toEqual({
      start: "2026-02-01",
      end: "2026-02-28",
    });
    expect(periodRangeFor("yearly", "2026")).toEqual({
      start: "2026-01-01",
      end: "2026-12-31",
    });
  });
});
