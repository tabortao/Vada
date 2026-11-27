/**
 * 作息提醒文案纯函数测试（v2.31.0 / T-3125）
 *
 * 覆盖：
 * - `11月26日 周四 · 20:28` 的 caption 格式（中文星期 + 补零）
 * - 早 / 晚安标题按天轮换且同一天稳定
 * - 待办为 0 / 有逾期 / 已完成 0 等分支文案
 * - 主按钮文案随 kind 变化
 */
import { describe, it, expect } from "vitest";
import {
  buildWorkReminderCopy,
  dayOfYear,
  pickByDay,
  formatCaption,
} from "../workReminder";
import type { WorkReminderPayload } from "@/types/workReminder";

/** 2026-11-26 是周四 */
const NOW = new Date(2026, 10, 26, 20, 28);

function payload(
  kind: WorkReminderPayload["kind"],
  stats: Partial<WorkReminderPayload["stats"]> = {},
): WorkReminderPayload {
  return {
    kind,
    fired_at: NOW.toISOString(),
    stats: {
      today_todo: 0,
      today_done: 0,
      active_projects: 0,
      overdue_tasks: 0,
      ...stats,
    },
    auto_close_seconds: 5,
  };
}

describe("dayOfYear", () => {
  it("1 月 1 日为第 1 天，12 月 31 日为第 365/366 天", () => {
    expect(dayOfYear(new Date(2026, 0, 1))).toBe(1);
    // 2026 非闰年
    expect(dayOfYear(new Date(2026, 11, 31))).toBe(365);
  });
});

describe("pickByDay", () => {
  it("按天数取模轮换，且不越界", () => {
    const pool = ["a", "b", "c"] as const;
    expect(pickByDay(pool, 1)).toBe("a");
    expect(pickByDay(pool, 2)).toBe("b");
    expect(pickByDay(pool, 3)).toBe("c");
    expect(pickByDay(pool, 4)).toBe("a");
    // 365 天：index = (365-1) % 3 = 1
    expect(pickByDay(pool, 365)).toBe("b");
  });
});

describe("formatCaption", () => {
  it("输出中文星期 + 补零时间", () => {
    expect(formatCaption(new Date(2026, 10, 26, 9, 5))).toBe("11月26日 周四 · 09:05");
    expect(formatCaption(new Date(2026, 10, 29, 18, 0))).toBe("11月29日 周日 · 18:00");
  });
});

describe("buildWorkReminderCopy", () => {
  it("早间：标题来自早间池且同一天稳定", () => {
    const a = buildWorkReminderCopy(payload("morning"), NOW);
    const b = buildWorkReminderCopy(payload("morning"), NOW);
    expect(a.title).toBe(b.title);
    expect(a.actionLabel).toBe("开工啦");
  });

  it("早间：有待办时包含待办数 / 项目数", () => {
    const copy = buildWorkReminderCopy(
      payload("morning", { today_todo: 3, active_projects: 2 }),
      NOW,
    );
    expect(copy.message).toContain("3 件待办");
    expect(copy.message).toContain("2 个进行中项目");
    expect(copy.message).not.toContain("逾期");
  });

  it("早间：有逾期任务时追加逾期提示", () => {
    const copy = buildWorkReminderCopy(
      payload("morning", { today_todo: 1, overdue_tasks: 2 }),
      NOW,
    );
    expect(copy.message).toContain("2 件已逾期");
  });

  it("早间：无待办时走鼓励空态文案", () => {
    const copy = buildWorkReminderCopy(payload("morning"), NOW);
    expect(copy.message).toContain("今天还没有排任务");
  });

  it("晚间：有完成项时给出完成数并提醒休息", () => {
    const copy = buildWorkReminderCopy(
      payload("evening", { today_done: 5, today_todo: 2 }),
      NOW,
    );
    expect(copy.message).toContain("已完成 5 件");
    expect(copy.message).toContain("还有 2 件留到明天");
    expect(copy.message).toContain("休息");
  });

  it("晚间：无剩余待办时不出现「留到明天」", () => {
    const copy = buildWorkReminderCopy(payload("evening", { today_done: 3 }), NOW);
    expect(copy.message).not.toContain("留到明天");
  });

  it("晚间：无完成项时走温和空态文案，按钮为「收工」", () => {
    const copy = buildWorkReminderCopy(payload("evening"), NOW);
    expect(copy.message).toContain("明天再战");
    expect(copy.actionLabel).toBe("收工");
  });

  it("caption 使用传入时间", () => {
    const copy = buildWorkReminderCopy(payload("evening"), NOW);
    expect(copy.caption).toBe("11月26日 周四 · 20:28");
  });

  it("午休：上午有完成项时给出数量并提醒吃饭", () => {
    const copy = buildWorkReminderCopy(payload("lunch", { today_done: 2 }), NOW);
    expect(copy.message).toContain("上午已完成 2 件");
    expect(copy.message).toContain("吃顿饭");
    expect(copy.actionLabel).toBe("去吃饭");
  });

  it("午休：上午无完成项时走温和文案", () => {
    const copy = buildWorkReminderCopy(payload("lunch"), NOW);
    expect(copy.message).toContain("上午先到这");
    expect(copy.title.length).toBeGreaterThan(0);
  });

  it("下午上班：有剩余待办与逾期时都体现", () => {
    const copy = buildWorkReminderCopy(
      payload("afternoon", { today_todo: 4, overdue_tasks: 1 }),
      NOW,
    );
    expect(copy.message).toContain("4 件待办");
    expect(copy.message).toContain("1 件已逾期");
    expect(copy.actionLabel).toBe("开始下午场");
  });

  it("下午上班：无待办时给出轻量建议", () => {
    const copy = buildWorkReminderCopy(payload("afternoon"), NOW);
    expect(copy.message).toContain("下午还没有排任务");
  });
});
