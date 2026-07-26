/**
 * sortByManual 排序函数单元测试（v2.20.0）
 *
 * 验证手动排序（学习滴答清单）：
 * - `sort_order` 越小越靠前（用户拖拽后的顺序）
 * - `sort_order` 缺失（旧数据）视为 0
 * - 同 `sort_order` 保持原相对顺序（稳定排序）
 * - `order` 参数仅用于 UI 一致性
 *
 * 调用方：`Tasks.tsx` 默认 `sortKey="manual"`，拖拽后强制切换回 manual
 */

import { describe, it, expect } from "vitest";
import type { Task } from "@/types/task";
import { sortByManual, sortTasks, type SortKey } from "@/lib/sort";

/** 测试用任务工厂 */
function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    project_id: "p1",
    title: "Test",
    description: null,
    priority: 2,
    status: "todo",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: null,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-01T00:00:00Z",
    tag_ids: [],
    ...overrides,
  };
}

describe("sortByManual (v2.20.0)", () => {
  it("1. 按 sort_order 升序排列", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", sort_order: 2 }),
      makeTask({ id: "b", sort_order: 0 }),
      makeTask({ id: "c", sort_order: 1 }),
    ];
    const result = sortByManual(tasks);
    expect(result.map((t) => t.id)).toEqual(["b", "c", "a"]);
  });

  it("2. sort_order 缺失视为 0（旧数据兼容）", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", sort_order: 5 }),
      makeTask({ id: "b" }), // 缺失 → 视为 0
      makeTask({ id: "c", sort_order: 3 }),
    ];
    const result = sortByManual(tasks);
    // b(0) < c(3) < a(5)
    expect(result.map((t) => t.id)).toEqual(["b", "c", "a"]);
  });

  it("3. 同 sort_order 保持原相对顺序（稳定排序）", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", sort_order: 1 }),
      makeTask({ id: "b", sort_order: 1 }),
      makeTask({ id: "c", sort_order: 1 }),
    ];
    const result = sortByManual(tasks);
    expect(result.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });

  it("4. order=desc 时按 sort_order 降序排列", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", sort_order: 0 }),
      makeTask({ id: "b", sort_order: 2 }),
      makeTask({ id: "c", sort_order: 1 }),
    ];
    const result = sortByManual(tasks, "desc");
    expect(result.map((t) => t.id)).toEqual(["b", "c", "a"]);
  });

  it("5. 空数组 → 空数组", () => {
    expect(sortByManual([])).toEqual([]);
  });

  it("6. 不修改入参数组（纯函数）", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", sort_order: 2 }),
      makeTask({ id: "b", sort_order: 0 }),
    ];
    const original = [...tasks];
    sortByManual(tasks);
    expect(tasks).toEqual(original);
  });

  it("7. 所有 sort_order=0 → 保持原顺序", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", sort_order: 0 }),
      makeTask({ id: "b", sort_order: 0 }),
      makeTask({ id: "c", sort_order: 0 }),
    ];
    const result = sortByManual(tasks);
    expect(result.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
});

describe("sortTasks 入口支持 manual (v2.20.0)", () => {
  it("8. sortTasks(tasks, 'manual', 'asc') 等同于 sortByManual(tasks)", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", sort_order: 2 }),
      makeTask({ id: "b", sort_order: 0 }),
      makeTask({ id: "c", sort_order: 1 }),
    ];
    const result = sortTasks(tasks, "manual" as SortKey, "asc");
    expect(result.map((t) => t.id)).toEqual(["b", "c", "a"]);
  });

  it("9. sortTasks 接受未知 key → 返回原数组（兜底）", () => {
    const tasks: Task[] = [makeTask({ id: "a", sort_order: 1 })];
    const result = sortTasks(tasks, "unknown" as SortKey, "asc");
    expect(result.map((t) => t.id)).toEqual(["a"]);
  });
});
