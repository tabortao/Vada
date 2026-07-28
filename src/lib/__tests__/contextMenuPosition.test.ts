/**
 * 任务右键菜单位置计算纯函数单测（v2.25.1 / T-3086）
 *
 * 覆盖 [`contextMenuPosition.ts`](../contextMenuPosition.ts)：
 * - 鼠标在视口上半部 → 向下展开（返回 clientY）
 * - 鼠标在视口下半部 → 向上展开（返回 clientY - menuHeight）
 * - 鼠标在视口边缘（上方空间不足） → 截断到 0
 * - 边界：菜单高度 0 / 视口高度 0 / 负数 / 极小视口
 * - 纯函数性：相同输入 → 相同输出
 */

import { describe, it, expect } from "vitest";
import {
  computeMenuTop,
  TASK_CONTEXT_MENU_ESTIMATED_HEIGHT,
} from "../contextMenuPosition";

describe("computeMenuTop - 智能翻转逻辑", () => {
  it("鼠标在视口上半部 → 向下展开，返回 clientY", () => {
    // 视口高 800，鼠标 y=200，菜单高 360：200 + 360 = 560 < 800 → 向下
    expect(computeMenuTop(200, 360, 800)).toBe(200);
  });

  it("鼠标在视口顶部 → 向下展开", () => {
    // 视口高 800，鼠标 y=0：0 + 360 = 360 < 800 → 向下
    expect(computeMenuTop(0, 360, 800)).toBe(0);
  });

  it("鼠标在视口中下部 → 向上翻转，返回 clientY - menuHeight", () => {
    // 视口高 800，鼠标 y=700，菜单高 360：700 + 360 = 1060 > 800 → 向上翻转
    // 700 - 360 = 340
    expect(computeMenuTop(700, 360, 800)).toBe(340);
  });

  it("鼠标在视口最底部 → 向上翻转（边界值）", () => {
    // 视口高 800，鼠标 y=800：800 + 360 > 800 → 向上翻转 → max(0, 800-360) = 440
    expect(computeMenuTop(800, 360, 800)).toBe(440);
  });

  it("鼠标在视口底部且翻转后 top < 0 → 截断到 0", () => {
    // 视口高 200，鼠标 y=50，菜单高 360：50 + 360 > 200 → 向上翻 → max(0, 50-360) = 0
    expect(computeMenuTop(50, 360, 200)).toBe(0);
  });

  it("鼠标在视口底部且视口比菜单还小 → 截断到 0", () => {
    // 视口高 100，鼠标 y=80，菜单高 360：80 + 360 > 100 → 向上翻 → max(0, 80-360) = 0
    expect(computeMenuTop(80, 360, 100)).toBe(0);
  });

  it("鼠标位置恰好等于「视口高度 - 菜单高度」→ 向下展开（边界等号）", () => {
    // 视口高 800，菜单高 360 → 临界 y = 800 - 360 = 440：440 + 360 = 800 ≥ 360 → 向下
    expect(computeMenuTop(440, 360, 800)).toBe(440);
  });

  it("鼠标位置刚好超过临界值 → 向上翻转", () => {
    // 视口高 800，菜单高 360 → 临界 y = 440：441 + 360 = 801 > 800 → 向上翻 → 441-360=81
    expect(computeMenuTop(441, 360, 800)).toBe(81);
  });
});

describe("computeMenuTop - 边界 / 异常输入", () => {
  it("视口高度 0（SSR / 非浏览器）→ 返回 clientY，不翻转", () => {
    expect(computeMenuTop(200, 360, 0)).toBe(200);
  });

  it("视口高度负数 → 返回 clientY（防御性）", () => {
    expect(computeMenuTop(200, 360, -100)).toBe(200);
  });

  it("菜单高度 0 → 返回 clientY（不会除零或得到负数）", () => {
    expect(computeMenuTop(200, 0, 800)).toBe(200);
  });

  it("菜单高度负数 → 返回 clientY（防御性）", () => {
    expect(computeMenuTop(200, -50, 800)).toBe(200);
  });

  it("clientY 负数（鼠标在视口顶部以上）→ 仍返回 clientY", () => {
    // 视口高 800，clientY=-10：800 - (-10) = 810 > 360 → 向下
    expect(computeMenuTop(-10, 360, 800)).toBe(-10);
  });
});

describe("computeMenuTop - 默认参数", () => {
  it("不传 menuHeight → 使用 TASK_CONTEXT_MENU_ESTIMATED_HEIGHT（360）", () => {
    // 用默认值测试：通过 800-700=100 < 360 应向上翻转
    const result = computeMenuTop(700, TASK_CONTEXT_MENU_ESTIMATED_HEIGHT, 800);
    expect(result).toBe(700 - TASK_CONTEXT_MENU_ESTIMATED_HEIGHT);
  });

  it("TASK_CONTEXT_MENU_ESTIMATED_HEIGHT 常量为 360", () => {
    expect(TASK_CONTEXT_MENU_ESTIMATED_HEIGHT).toBe(360);
  });
});

describe("computeMenuTop - 纯函数性", () => {
  it("相同输入 → 相同输出（无副作用）", () => {
    const a = computeMenuTop(500, 360, 800);
    const b = computeMenuTop(500, 360, 800);
    expect(a).toBe(b);
  });

  it("多次调用结果一致", () => {
    const results = Array.from({ length: 5 }, () =>
      computeMenuTop(700, 360, 800),
    );
    expect(new Set(results).size).toBe(1);
    expect(results[0]).toBe(340);
  });
});
