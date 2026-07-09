/**
 * 任务筛选函数单元测试
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { Task } from "@/types/task";
import {
  isThisWeek,
  isOverdueOpen,
  filterByView,
  filterByExtra,
  searchTasks,
  getTaskAnchorDate,
} from "@/lib/filter";
import type { TaskViewKey } from "@/stores/feature";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    project_id: "p1",
    title: "Default",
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

describe("isThisWeek", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 2026-07-07 是周二
    vi.setSystemTime(new Date("2026-07-07T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns false for null/undefined", () => {
    expect(isThisWeek(null)).toBe(false);
    expect(isThisWeek(undefined)).toBe(false);
  });

  it("returns false for invalid date", () => {
    expect(isThisWeek("not-a-date")).toBe(false);
  });

  it("returns true for same week (周三)", () => {
    // 用本地时间构造避免时区问题
    const localDate = new Date(2026, 6, 8).toISOString(); // 7月8日（周三）
    expect(isThisWeek(localDate)).toBe(true);
  });

  it("returns false for next week", () => {
    const localDate = new Date(2026, 6, 14).toISOString(); // 7月14日（周二）
    expect(isThisWeek(localDate)).toBe(false);
  });
});

describe("isOverdueOpen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-07T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns true for undone past task", () => {
    const t = makeTask({ due_date: "2026-07-06T00:00:00Z", status: "todo" });
    expect(isOverdueOpen(t)).toBe(true);
  });

  it("returns false for completed task even if past due", () => {
    const t = makeTask({ due_date: "2026-07-06T00:00:00Z", status: "done" });
    expect(isOverdueOpen(t)).toBe(false);
  });

  it("returns false for task without due_date", () => {
    const t = makeTask({ due_date: null });
    expect(isOverdueOpen(t)).toBe(false);
  });
});

describe("filterByView", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-07T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const tasks: Task[] = [
    makeTask({ id: "inbox", inbox: true }),
    makeTask({ id: "today-due", due_date: new Date(2026, 6, 7).toISOString() }),
    makeTask({ id: "overdue", due_date: "2026-07-05T00:00:00Z", status: "todo" }),
    makeTask({ id: "doing", status: "doing" }),
    makeTask({ id: "normal", due_date: "2026-08-01T00:00:00Z" }),
  ];

  it("'all' returns all tasks", () => {
    expect(filterByView(tasks, "all" as TaskViewKey).length).toBe(5);
  });

  it("'inbox' returns only inbox tasks", () => {
    const result = filterByView(tasks, "inbox" as TaskViewKey);
    expect(result.map((t) => t.id)).toEqual(["inbox"]);
  });

  it("'today' includes today-due and overdue", () => {
    const result = filterByView(tasks, "today" as TaskViewKey);
    expect(result.map((t) => t.id).sort()).toEqual(["overdue", "today-due"]);
  });

  it("'today' 包含无 due_date 但 created_at 是今天的任务", () => {
    // 用本地时间构造「今天」的 ISO
    const todayIso = new Date(2026, 6, 7, 9, 0, 0).toISOString();
    const t = makeTask({
      id: "created-today",
      due_date: null,
      created_at: todayIso,
    });
    const result = filterByView([t], "today" as TaskViewKey);
    expect(result.map((x) => x.id)).toEqual(["created-today"]);
  });

  it("'today' 无 due_date 时优先用 started_at 而非 created_at", () => {
    // started_at 是今天，created_at 是昨天 → 应被 today 视图收入
    const todayIso = new Date(2026, 6, 7, 9, 0, 0).toISOString();
    const yesterdayIso = new Date(2026, 6, 6, 9, 0, 0).toISOString();
    const t = makeTask({
      id: "started-today",
      due_date: null,
      started_at: todayIso,
      created_at: yesterdayIso,
    });
    const result = filterByView([t], "today" as TaskViewKey);
    expect(result.map((x) => x.id)).toEqual(["started-today"]);
  });

  it("'today' 排除无 due_date 且 created_at 不是今天的任务", () => {
    // created_at 在一周前，无 due_date → 不应进入 today
    const oldIso = new Date(2026, 5, 30, 9, 0, 0).toISOString();
    const t = makeTask({
      id: "old-task",
      due_date: null,
      created_at: oldIso,
    });
    const result = filterByView([t], "today" as TaskViewKey);
    expect(result).toEqual([]);
  });

  it("'week' 包含无 due_date 但 created_at 在本周的任务", () => {
    // 2026-07-08 是周三（本周内）
    const weekIso = new Date(2026, 6, 8, 9, 0, 0).toISOString();
    const t = makeTask({
      id: "created-this-week",
      due_date: null,
      created_at: weekIso,
    });
    const result = filterByView([t], "week" as TaskViewKey);
    expect(result.map((x) => x.id)).toEqual(["created-this-week"]);
  });

  it("'doing' returns only doing tasks", () => {
    const result = filterByView(tasks, "doing" as TaskViewKey);
    expect(result.map((t) => t.id)).toEqual(["doing"]);
  });
});

describe("getTaskAnchorDate", () => {
  it("优先返回 due_date", () => {
    const t = makeTask({
      due_date: "2026-08-01T00:00:00Z",
      started_at: "2026-07-15T00:00:00Z",
      created_at: "2026-07-01T00:00:00Z",
    });
    expect(getTaskAnchorDate(t)).toBe("2026-08-01T00:00:00Z");
  });

  it("无 due_date 时返回 started_at", () => {
    const t = makeTask({
      due_date: null,
      started_at: "2026-07-15T00:00:00Z",
      created_at: "2026-07-01T00:00:00Z",
    });
    expect(getTaskAnchorDate(t)).toBe("2026-07-15T00:00:00Z");
  });

  it("无 due_date 且无 started_at 时返回 created_at", () => {
    const t = makeTask({
      due_date: null,
      started_at: null,
      created_at: "2026-07-01T00:00:00Z",
    });
    expect(getTaskAnchorDate(t)).toBe("2026-07-01T00:00:00Z");
  });

  it("全部为 null 时返回 null", () => {
    const t = makeTask({
      due_date: null,
      started_at: null,
      created_at: null as unknown as string,
    });
    expect(getTaskAnchorDate(t)).toBeNull();
  });
});

describe("filterByExtra", () => {
  const tasks: Task[] = [
    makeTask({ id: "p0", priority: 0, status: "todo" }),
    makeTask({ id: "p1", priority: 1, status: "doing" }),
    makeTask({ id: "fav", priority: 2, status: "todo", is_favorite: true }),
  ];

  it("filters by status", () => {
    expect(filterByExtra(tasks, { status: "doing" }).map((t) => t.id)).toEqual(["p1"]);
  });

  it("filters by priority", () => {
    expect(filterByExtra(tasks, { priority: 0 }).map((t) => t.id)).toEqual(["p0"]);
  });

  it("filters by favoriteOnly", () => {
    expect(filterByExtra(tasks, { favoriteOnly: true }).map((t) => t.id)).toEqual(["fav"]);
  });

  it("AND-combines multiple filters", () => {
    expect(
      filterByExtra(tasks, { status: "todo", priority: 0 }).map((t) => t.id)
    ).toEqual(["p0"]);
  });
});

describe("searchTasks", () => {
  const tasks: Task[] = [
    makeTask({ id: "a", title: "提交雨水计算书", description: "海绵城市项目" }),
    makeTask({ id: "b", title: "客户会议", description: null }),
    makeTask({ id: "c", title: "现场勘查", description: "Sponge city inspection" }),
  ];

  it("returns all for empty keyword", () => {
    expect(searchTasks(tasks, "").length).toBe(3);
  });

  it("matches title (case-insensitive)", () => {
    expect(searchTasks(tasks, "雨水").map((t) => t.id)).toEqual(["a"]);
    expect(searchTasks(tasks, "SPONGE").map((t) => t.id)).toEqual(["c"]);
  });

  it("matches description", () => {
    expect(searchTasks(tasks, "海绵").map((t) => t.id)).toEqual(["a"]);
  });
});
