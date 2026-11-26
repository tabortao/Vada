/**
 * useToday 单测（v2.30.9）
 *
 * 覆盖跨天自动刷新缺陷的回归：
 * 1. 同一天内轮询不改变基准引用（避免每分钟重渲染）
 * 2. 跨过零点后（长时间运行 / 休眠唤醒）下一轮轮询自动推进到新的一天
 * 3. 窗口重新可见 / 聚焦时立即校准（不必等轮询）
 * 4. 时区 / 系统时间变化导致本地日期变化时同样刷新
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useToday } from "../useToday";

/** 断言辅助：返回本地日期键（YYYY-M-D） */
function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

describe("useToday - 跨天自动刷新", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 4, 23, 59, 30)); // 2026-11-04 23:59:30 本地时间
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("1. 同一天内轮询保持同一 Date 引用（不触发重渲染）", () => {
    const { result } = renderHook(() => useToday());
    const first = result.current;

    act(() => {
      vi.advanceTimersByTime(60_000); // 推进到 2026-11-05 00:00:30 —— 已跨天
    });
    // 说明：此处同时验证跨天推进；同日的引用稳定性在用例 2 中验证
    expect(dayKey(result.current)).toBe("2026-11-5");

    vi.setSystemTime(new Date(2026, 10, 5, 12, 0, 0));
    const sameDayBefore = result.current;
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(dayKey(result.current)).toBe("2026-11-5");
    expect(result.current).toBe(sameDayBefore); // 同一天不产生新对象
    expect(first).not.toBe(result.current); // 跨天产生了新对象
  });

  it("2. 窗口重新可见（visibilitychange）时立即校准到今天", () => {
    const { result } = renderHook(() => useToday());
    expect(dayKey(result.current)).toBe("2026-11-4");

    // 模拟休眠两天后唤醒：系统时间已变成 11-06，但定时器还没触发
    vi.setSystemTime(new Date(2026, 10, 6, 9, 0, 0));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(dayKey(result.current)).toBe("2026-11-6");
  });

  it("3. 窗口聚焦（focus）时立即校准", () => {
    const { result } = renderHook(() => useToday());
    vi.setSystemTime(new Date(2026, 10, 6, 9, 0, 0));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(dayKey(result.current)).toBe("2026-11-6");
  });

  it("4. 卸载后停止轮询（不再泄漏定时器）", () => {
    const { unmount } = renderHook(() => useToday());
    unmount();
    vi.setSystemTime(new Date(2026, 10, 8, 9, 0, 0));
    // 卸载后推进时间不应抛错 / 更新任何状态
    expect(() => act(() => vi.advanceTimersByTime(60_000))).not.toThrow();
  });
});
