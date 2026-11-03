/**
 * 任务进度取值规则测试（v2.30.7）
 *
 * 核心约束：时间轴条形与任务详情进度条必须得到相同百分比。
 */

import { describe, it, expect } from "vitest";
import { clampTaskProgress, resolveTaskProgress } from "../taskProgress";

describe("clampTaskProgress", () => {
  it("保留 0-100 的整数", () => {
    expect(clampTaskProgress(0)).toBe(0);
    expect(clampTaskProgress(42)).toBe(42);
    expect(clampTaskProgress(100)).toBe(100);
  });

  it("越界值 clamp 到 0-100", () => {
    expect(clampTaskProgress(150)).toBe(100);
    expect(clampTaskProgress(-10)).toBe(0);
  });

  it("小数四舍五入、缺省 / 非法值按 0", () => {
    expect(clampTaskProgress(33.6)).toBe(34);
    expect(clampTaskProgress(undefined)).toBe(0);
    expect(clampTaskProgress(Number.NaN)).toBe(0);
  });
});

describe("resolveTaskProgress", () => {
  it("未完成任务取手动进度", () => {
    expect(resolveTaskProgress(62, false)).toBe(62);
    expect(resolveTaskProgress(undefined, false)).toBe(0);
  });

  it("已完成任务固定 100%，忽略手动进度", () => {
    expect(resolveTaskProgress(30, true)).toBe(100);
    expect(resolveTaskProgress(undefined, true)).toBe(100);
  });
});
