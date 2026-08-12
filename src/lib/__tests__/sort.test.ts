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

/**
 * v2.27.1 T-3101：置顶任务（is_favorite=true）优先排序
 *
 * 背景：用户反馈"任务台右键置顶后，任务没有排到顶部"。
 * 根因：sortTasks 完全忽略 is_favorite 字段，即使数据库写入成功 UI 也不变。
 * 修复：sortTasks 入口先按 is_favorite 降序分区，再按 sortKey 排序。
 *
 * 设计要点：
 * - 置顶任务（is_favorite=true）始终排在非置顶任务之前
 * - 同 is_favorite 等级内仍按 sortKey 排序（manual/due_date/priority/created_at）
 * - 不破坏分组语义（组内最前，不跨组）
 */
describe("sortTasks (is_favorite 置顶优先)", () => {
  it("置顶任务排在非置顶任务之前（manual 排序）", () => {
    const list: Task[] = [
      makeTask({ id: "a", is_favorite: false, sort_order: 0 }),
      makeTask({ id: "b", is_favorite: true, sort_order: 10 }),
      makeTask({ id: "c", is_favorite: false, sort_order: 1 }),
    ];
    const result = sortTasks(list, "manual", "asc");
    // b 置顶 → 第一；a/c 同 is_favorite=false → 按 sort_order 升序
    expect(result.map((t) => t.id)).toEqual(["b", "a", "c"]);
  });

  it("置顶任务排在非置顶任务之前（due_date 排序）", () => {
    const list: Task[] = [
      makeTask({ id: "a", is_favorite: false, due_date: "2026-07-01" }),
      makeTask({ id: "b", is_favorite: true, due_date: "2026-07-10" }),
      makeTask({ id: "c", is_favorite: false, due_date: "2026-07-05" }),
    ];
    const result = sortTasks(list, "due_date", "asc");
    // b 置顶 → 第一（即使 due_date 最晚）；a/c 按 due_date 升序
    expect(result.map((t) => t.id)).toEqual(["b", "a", "c"]);
  });

  it("置顶任务排在非置顶任务之前（priority 排序）", () => {
    const list: Task[] = [
      makeTask({ id: "a", is_favorite: false, priority: 0 }), // P0
      makeTask({ id: "b", is_favorite: true, priority: 3 }),  // P3
    ];
    const result = sortTasks(list, "priority", "asc");
    // b 置顶 → 第一（即使优先级最低）；a 第二
    expect(result.map((t) => t.id)).toEqual(["b", "a"]);
  });

  it("置顶任务排在非置顶任务之前（created_at 排序）", () => {
    const list: Task[] = [
      makeTask({ id: "a", is_favorite: false, created_at: "2026-07-01T00:00:00Z" }),
      makeTask({ id: "b", is_favorite: true, created_at: "2026-07-05T00:00:00Z" }),
    ];
    const result = sortTasks(list, "created_at", "desc");
    // b 置顶 → 第一（即使创建时间不是最新）；a 第二
    expect(result.map((t) => t.id)).toEqual(["b", "a"]);
  });

  it("多个置顶任务之间仍按 sortKey 排序", () => {
    const list: Task[] = [
      makeTask({ id: "a", is_favorite: true, sort_order: 5 }),
      makeTask({ id: "b", is_favorite: true, sort_order: 1 }),
      makeTask({ id: "c", is_favorite: false, sort_order: 0 }),
    ];
    const result = sortTasks(list, "manual", "asc");
    // 置顶组内按 sort_order：b(1) < a(5)；c 非置顶 → 最后
    expect(result.map((t) => t.id)).toEqual(["b", "a", "c"]);
  });

  it("全部置顶时退化为正常 sortKey 排序", () => {
    const list: Task[] = [
      makeTask({ id: "a", is_favorite: true, sort_order: 5 }),
      makeTask({ id: "b", is_favorite: true, sort_order: 1 }),
    ];
    const result = sortTasks(list, "manual", "asc");
    expect(result.map((t) => t.id)).toEqual(["b", "a"]);
  });

  it("全部未置顶时退化为正常 sortKey 排序", () => {
    const list: Task[] = [
      makeTask({ id: "a", is_favorite: false, sort_order: 5 }),
      makeTask({ id: "b", is_favorite: false, sort_order: 1 }),
    ];
    const result = sortTasks(list, "manual", "asc");
    expect(result.map((t) => t.id)).toEqual(["b", "a"]);
  });

  it("不修改入参数组（纯函数）", () => {
    const list: Task[] = [
      makeTask({ id: "a", is_favorite: false, sort_order: 0 }),
      makeTask({ id: "b", is_favorite: true, sort_order: 1 }),
    ];
    const original = [...list];
    sortTasks(list, "manual", "asc");
    expect(list).toEqual(original);
  });
});

/**
 * v2.28.5：manual + desc 默认排序 — 新建任务排最前（置顶除外）
 *
 * 背景：用户反馈"新建的任务需要在最上方（置顶除外），排序方式默认为手动降序"。
 * 设计：新建任务 sort_order = max+1（最大），manual 降序下 sort_order 最大者排最前，
 *       因此新建任务自然出现在列表最上方；置顶任务（is_favorite=true）仍优先于一切。
 *
 * 验证点：
 * 1. 非置顶任务中，sort_order 最大者（新建任务）排最前
 * 2. 置顶任务仍排在所有非置顶任务之前
 * 3. 置顶任务之间也按 sort_order 降序
 */
describe("sortTasks (v2.28.5 manual+desc 新建任务排最前)", () => {
  it("非置顶任务：sort_order 最大者（新建任务）排最前", () => {
    // 模拟：旧任务 sort_order=0,1,2；新建任务 sort_order=3（max+1）
    const list: Task[] = [
      makeTask({ id: "old1", is_favorite: false, sort_order: 0 }),
      makeTask({ id: "old2", is_favorite: false, sort_order: 1 }),
      makeTask({ id: "old3", is_favorite: false, sort_order: 2 }),
      makeTask({ id: "new", is_favorite: false, sort_order: 3 }),
    ];
    const result = sortTasks(list, "manual", "desc");
    // 降序：new(3) > old3(2) > old2(1) > old1(0)
    expect(result.map((t) => t.id)).toEqual(["new", "old3", "old2", "old1"]);
  });

  it("置顶任务仍优先于新建的非置顶任务", () => {
    // 置顶任务 sort_order=0（最小），新建任务 sort_order=99（最大）
    const list: Task[] = [
      makeTask({ id: "pinned", is_favorite: true, sort_order: 0 }),
      makeTask({ id: "new", is_favorite: false, sort_order: 99 }),
    ];
    const result = sortTasks(list, "manual", "desc");
    // pinned 置顶 → 第一；new 非置顶 → 第二（尽管 sort_order 最大）
    expect(result.map((t) => t.id)).toEqual(["pinned", "new"]);
  });

  it("置顶任务之间按 sort_order 降序", () => {
    const list: Task[] = [
      makeTask({ id: "pin1", is_favorite: true, sort_order: 1 }),
      makeTask({ id: "pin2", is_favorite: true, sort_order: 5 }),
      makeTask({ id: "new", is_favorite: false, sort_order: 100 }),
    ];
    const result = sortTasks(list, "manual", "desc");
    // 置顶组内降序：pin2(5) > pin1(1)；new 非置顶 → 最后
    expect(result.map((t) => t.id)).toEqual(["pin2", "pin1", "new"]);
  });

  it("混合场景：置顶 + 新建 + 旧任务，顺序正确", () => {
    const list: Task[] = [
      makeTask({ id: "old1", is_favorite: false, sort_order: 0 }),
      makeTask({ id: "pin", is_favorite: true, sort_order: 3 }),
      makeTask({ id: "old2", is_favorite: false, sort_order: 5 }),
      makeTask({ id: "new", is_favorite: false, sort_order: 10 }),
    ];
    const result = sortTasks(list, "manual", "desc");
    // 置顶组：pin(3)
    // 非置顶组降序：new(10) > old2(5) > old1(0)
    expect(result.map((t) => t.id)).toEqual(["pin", "new", "old2", "old1"]);
  });
});
