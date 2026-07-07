/**
 * 任务排序函数单元测试
 */
import { describe, it, expect } from "vitest";
import type { Task } from "@/types/task";
import {
  sortByDueDate,
  sortByPriority,
  sortByCreatedAt,
  sortTasks,
  type SortKey,
} from "@/lib/sort";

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

describe("sortByDueDate", () => {
  it("returns empty array for empty input", () => {
    expect(sortByDueDate([])).toEqual([]);
  });

  it("puts null due_date at the end", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", due_date: null }),
      makeTask({ id: "b", due_date: "2026-07-10" }),
      makeTask({ id: "c", due_date: null }),
    ];
    const result = sortByDueDate(tasks);
    expect(result.map((t) => t.id)).toEqual(["b", "a", "c"]);
  });

  it("sorts ascending by default", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", due_date: "2026-07-10" }),
      makeTask({ id: "b", due_date: "2026-07-05" }),
      makeTask({ id: "c", due_date: "2026-07-15" }),
    ];
    expect(sortByDueDate(tasks).map((t) => t.id)).toEqual(["b", "a", "c"]);
  });

  it("sorts descending when order='desc'", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", due_date: "2026-07-10" }),
      makeTask({ id: "b", due_date: "2026-07-05" }),
    ];
    const result = sortByDueDate(tasks, "desc");
    // 非 null 按降序，null 在末尾
    expect(result.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("does not mutate the input array", () => {
    const tasks: Task[] = [makeTask({ id: "a", due_date: "2026-07-10" })];
    const original = [...tasks];
    sortByDueDate(tasks);
    expect(tasks).toEqual(original);
  });

  it("is stable for equal keys", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", due_date: "2026-07-10", priority: 1 }),
      makeTask({ id: "b", due_date: "2026-07-10", priority: 2 }),
    ];
    const result = sortByDueDate(tasks);
    expect(result.map((t) => t.id)).toEqual(["a", "b"]);
  });
});

describe("sortByPriority", () => {
  it("sorts by priority asc (P0 first)", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", priority: 2 }),
      makeTask({ id: "b", priority: 0 }),
      makeTask({ id: "c", priority: 1 }),
    ];
    expect(sortByPriority(tasks).map((t) => t.id)).toEqual(["b", "c", "a"]);
  });

  it("sorts desc when order='desc'", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", priority: 0 }),
      makeTask({ id: "b", priority: 3 }),
    ];
    expect(sortByPriority(tasks, "desc").map((t) => t.id)).toEqual(["b", "a"]);
  });
});

describe("sortByCreatedAt", () => {
  it("sorts desc by default (newest first)", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", created_at: "2026-07-01T00:00:00Z" }),
      makeTask({ id: "b", created_at: "2026-07-05T00:00:00Z" }),
      makeTask({ id: "c", created_at: "2026-07-03T00:00:00Z" }),
    ];
    expect(sortByCreatedAt(tasks).map((t) => t.id)).toEqual(["b", "c", "a"]);
  });

  it("sorts asc when order='asc'", () => {
    const tasks: Task[] = [
      makeTask({ id: "a", created_at: "2026-07-01T00:00:00Z" }),
      makeTask({ id: "b", created_at: "2026-07-05T00:00:00Z" }),
    ];
    expect(sortByCreatedAt(tasks, "asc").map((t) => t.id)).toEqual(["a", "b"]);
  });
});

describe("sortTasks (通用入口)", () => {
  const tasks: Task[] = [
    makeTask({
      id: "a",
      priority: 2,
      due_date: "2026-07-10",
      created_at: "2026-07-01T00:00:00Z",
    }),
    makeTask({
      id: "b",
      priority: 0,
      due_date: "2026-07-05",
      created_at: "2026-07-05T00:00:00Z",
    }),
  ];

  it("按 due_date 排序", () => {
    const result = sortTasks(tasks, "due_date" as SortKey, "asc");
    expect(result[0].id).toBe("b");
  });

  it("按 priority 排序", () => {
    const result = sortTasks(tasks, "priority" as SortKey, "asc");
    expect(result[0].id).toBe("b");
  });

  it("按 created_at 排序", () => {
    const result = sortTasks(tasks, "created_at" as SortKey, "desc");
    expect(result[0].id).toBe("b");
  });
});
