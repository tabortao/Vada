import { describe, it, expect } from "vitest";

import {
  extractPlaceholderKeys,
  monthlyPeriodKey,
  renderTemplate,
  reportPeriodRange,
  weeklyPeriodKey,
  yearlyPeriodKey,
} from "../report";

describe("renderTemplate", () => {
  it("replaces known keys", () => {
    expect(
      renderTemplate("项目：{{name}}，完成率 {{rate}}%", {
        name: "Vada",
        rate: 85,
      }),
    ).toBe("项目：Vada，完成率 85%");
  });

  it("keeps unknown keys intact", () => {
    expect(renderTemplate("{{已知}} 和 {{未知}}", { 已知: "X" })).toBe(
      "X 和 {{未知}}",
    );
  });

  it("handles empty template", () => {
    expect(renderTemplate("", { a: 1 })).toBe("");
  });

  it("handles null and undefined as empty string", () => {
    expect(
      renderTemplate("[{{a}}][{{b}}]", {
        a: null as unknown as string,
        b: undefined,
      }),
    ).toBe("[][]");
  });

  it("replaces multiple occurrences of same key", () => {
    expect(
      renderTemplate("{{x}} and {{x}}", { x: "OK" }),
    ).toBe("OK and OK");
  });

  it("replaces boolean values", () => {
    expect(renderTemplate("{{flag}}", { flag: true })).toBe("true");
  });
});

describe("extractPlaceholderKeys", () => {
  it("extracts all unique keys in order", () => {
    const keys = extractPlaceholderKeys(
      "{{a}} {{b}} {{a}} {{c}} {{b}}",
    );
    expect(keys).toEqual(["a", "b", "c"]);
  });

  it("returns empty array for template without placeholders", () => {
    expect(extractPlaceholderKeys("hello world")).toEqual([]);
  });

  it("trims whitespace inside braces", () => {
    expect(extractPlaceholderKeys("{{ name }}")).toEqual(["name"]);
  });
});

describe("reportPeriodRange", () => {
  it("weekly range is 7 days inclusive (Mon to Sun)", () => {
    // 2026-07-08 是周三，所在周是 2026-07-06 (Mon) ~ 2026-07-12 (Sun)
    const r = reportPeriodRange("weekly", new Date(2026, 6, 8));
    expect(r.start).toBe("2026-07-06");
    expect(r.end).toBe("2026-07-12");
  });

  it("monthly range covers full month", () => {
    const r = reportPeriodRange("monthly", new Date(2026, 1, 15)); // Feb
    expect(r.start).toBe("2026-02-01");
    expect(r.end).toBe("2026-02-28");
  });

  it("monthly range handles 31-day months", () => {
    const r = reportPeriodRange("monthly", new Date(2026, 0, 15)); // Jan
    expect(r.start).toBe("2026-01-01");
    expect(r.end).toBe("2026-01-31");
  });

  it("yearly range is full year", () => {
    const r = reportPeriodRange("yearly", new Date(2026, 6, 8));
    expect(r.start).toBe("2026-01-01");
    expect(r.end).toBe("2026-12-31");
  });

  it("adhoc defaults to last 7 days", () => {
    // 2026-07-08 - 6 = 2026-07-02，区间 [02,08] 共 7 天（含首尾）
    const r = reportPeriodRange("adhoc", new Date(2026, 6, 8));
    expect(r.start).toBe("2026-07-02");
    expect(r.end).toBe("2026-07-08");
  });
});

describe("periodKey generators", () => {
  it("weeklyPeriodKey returns ISO format", () => {
    // 2026-07-08 是周三，对应 ISO 2026-W28
    expect(weeklyPeriodKey(new Date(2026, 6, 8))).toBe("2026-W28");
  });

  it("monthlyPeriodKey returns YYYY-MM", () => {
    expect(monthlyPeriodKey(new Date(2026, 6, 8))).toBe("2026-07");
  });

  it("yearlyPeriodKey returns YYYY", () => {
    expect(yearlyPeriodKey(new Date(2026, 6, 8))).toBe("2026");
  });
});
