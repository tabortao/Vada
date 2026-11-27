/**
 * 喝水 / 站立提醒文案测试（v2.32.0 / T-3126）
 */
import { describe, it, expect } from "vitest";
import { buildWaterReminderCopy } from "../waterReminder";
import type { WaterReminderPayload } from "@/types/waterReminder";

const NOW = new Date(2026, 10, 26, 10, 5, 0); // 2026-11-26 周四 10:05

function payload(
  kind: WaterReminderPayload["kind"],
  overrides: Partial<WaterReminderPayload> = {},
): WaterReminderPayload {
  return {
    kind,
    fired_at: "2026-11-26T10:05:00+08:00",
    amount_ml: 250,
    today_total_ml: 0,
    today_cups: 0,
    stand_delay_minutes: 20,
    auto_close_seconds: 10,
    ...overrides,
  };
}

describe("buildWaterReminderCopy", () => {
  it("喝水：今天还没喝时给出建议水量", () => {
    const copy = buildWaterReminderCopy(payload("drink"), NOW);
    expect(copy.message).toContain("今天还没喝水");
    expect(copy.message).toContain("250ml");
    expect(copy.actionLabel).toBe("喝了 250ml");
    expect(copy.caption).toBe("11月26日 周四 · 10:05");
  });

  it("喝水：已有累计时展示今日总量", () => {
    const copy = buildWaterReminderCopy(
      payload("drink", { today_total_ml: 750, today_cups: 3 }),
      NOW,
    );
    expect(copy.message).toContain("750ml");
    expect(copy.message).not.toContain("还没喝水");
  });

  it("站立：包含最近一杯水量与延迟分钟", () => {
    const copy = buildWaterReminderCopy(
      payload("stand", { amount_ml: 200, stand_delay_minutes: 25 }),
      NOW,
    );
    expect(copy.message).toContain("200ml");
    expect(copy.message).toContain("25 分钟");
    expect(copy.actionLabel).toBe("起来活动");
  });

  it("站立：延迟缺失时按 20 分钟兜底", () => {
    const copy = buildWaterReminderCopy(
      payload("stand", { stand_delay_minutes: 0 }),
      NOW,
    );
    expect(copy.message).toContain("20 分钟");
  });

  it("同一天标题稳定（按天轮换）", () => {
    const a = buildWaterReminderCopy(payload("drink"), NOW);
    const b = buildWaterReminderCopy(payload("drink"), new Date(2026, 10, 26, 17, 30));
    expect(a.title).toBe(b.title);
  });
});
