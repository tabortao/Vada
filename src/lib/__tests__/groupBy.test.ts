/**
 * 任务分组纯函数单元测试（v2.27.0）
 *
 * 覆盖 4 种分组模式：none / project / status / priority
 * + 空列表、收件箱置顶、状态字典顺序、优先级顺序、空桶过滤
 */
import { describe, it, expect } from "vitest";
import type { Task } from "@/types/task";
import { groupByTasks, type TaskGroupKey } from "@/lib/groupBy";
import type { TaskStatusOption } from "@/hooks/useTaskStatuses";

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

/** 测试用项目列表 */
const PROJECTS = [
  { id: "p1", name: "项目A" },
  { id: "p2", name: "项目B" },
];

/** 测试用状态选项（模拟 useTaskStatusOptions 返回值，按 sort_order 升序） */
const STATUS_OPTIONS: TaskStatusOption[] = [
  { value: "todo", label: "待办", color: "#E5E7EB", kind: "active", icon: null, is_system: true, sort_order: 0 },
  { value: "doing", label: "进行中", color: "#D6EAF8", kind: "active", icon: null, is_system: true, sort_order: 1 },
  { value: "short_term", label: "短期", color: "#EBE0F2", kind: "active", icon: null, is_system: true, sort_order: 2 },
  { value: "long_term", label: "长期", color: "#FCE4EC", kind: "active", icon: null, is_system: true, sort_order: 3 },
  { value: "done", label: "已完成", color: "#D6F0E5", kind: "completed", icon: null, is_system: true, sort_order: 4 },
  { value: "cancelled", label: "已取消", color: "#FCE5D2", kind: "cancelled", icon: null, is_system: true, sort_order: 5 },
];

const OPTS = { projects: PROJECTS, statusOptions: STATUS_OPTIONS };

describe("groupByTasks - none（无分组）", () => {
  it("returns single group for empty input", () => {
    const groups = groupByTasks([], "none", OPTS);
    expect(groups).toHaveLength(1);
    expect(groups[0].tasks).toEqual([]);
  });

  it("returns single group containing all tasks", () => {
    const tasks = [
      makeTask({ id: "a", project_id: "p1", status: "todo", priority: 0 }),
      makeTask({ id: "b", project_id: "p2", status: "doing", priority: 3 }),
      makeTask({ id: "c", project_id: null, status: "done", priority: 1 }),
    ];
    const groups = groupByTasks(tasks, "none", OPTS);
    expect(groups).toHaveLength(1);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
});

describe("groupByTasks - project（按项目分组）", () => {
  it("groups by project_id", () => {
    const tasks = [
      makeTask({ id: "a", project_id: "p1" }),
      makeTask({ id: "b", project_id: "p2" }),
      makeTask({ id: "c", project_id: "p1" }),
    ];
    const groups = groupByTasks(tasks, "project", OPTS);
    expect(groups.map((g) => g.label)).toEqual(["项目A", "项目B"]);
    const a = groups.find((g) => g.label === "项目A")!;
    expect(a.tasks.map((t) => t.id).sort()).toEqual(["a", "c"]);
  });

  it("puts inbox (project_id=null) first", () => {
    const tasks = [
      makeTask({ id: "a", project_id: "p1" }),
      makeTask({ id: "b", project_id: null }),
      makeTask({ id: "c", project_id: "p2" }),
    ];
    const groups = groupByTasks(tasks, "project", OPTS);
    expect(groups[0].label).toBe("收件箱");
    expect(groups[0].tasks.map((t) => t.id)).toEqual(["b"]);
  });

  it("labels deleted project as 已删除项目", () => {
    const tasks = [makeTask({ id: "a", project_id: "ghost" })];
    const groups = groupByTasks(tasks, "project", OPTS);
    expect(groups[0].label).toBe("已删除项目");
  });

  it("sorts projects by name (after inbox)", () => {
    const projects = [
      { id: "pz", name: "Z项目" },
      { id: "pa", name: "A项目" },
    ];
    const tasks = [
      makeTask({ id: "1", project_id: "pz" }),
      makeTask({ id: "2", project_id: "pa" }),
    ];
    const groups = groupByTasks(tasks, "project", { projects, statusOptions: STATUS_OPTIONS });
    // 收件箱无任务 → 仅两个项目，按名升序
    expect(groups.map((g) => g.label)).toEqual(["A项目", "Z项目"]);
  });
});

describe("groupByTasks - status（按状态分组）", () => {
  it("groups by status following statusOptions order", () => {
    const tasks = [
      makeTask({ id: "a", status: "doing" }),
      makeTask({ id: "b", status: "todo" }),
      makeTask({ id: "c", status: "doing" }),
      makeTask({ id: "d", status: "long_term" }),
    ];
    const groups = groupByTasks(tasks, "status", OPTS);
    // 按 STATUS_OPTIONS 顺序：todo, doing, long_term（short_term/done/cancelled 空桶被过滤）
    expect(groups.map((g) => g.label)).toEqual(["待办", "进行中", "长期"]);
    const doing = groups.find((g) => g.label === "进行中")!;
    expect(doing.tasks.map((t) => t.id).sort()).toEqual(["a", "c"]);
  });

  it("filters out empty status buckets", () => {
    const tasks = [makeTask({ id: "a", status: "done" })];
    const groups = groupByTasks(tasks, "status", OPTS);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("已完成");
  });

  it("appends unknown status at end as fallback label", () => {
    const tasks = [makeTask({ id: "a", status: "custom_xyz" })];
    const groups = groupByTasks(tasks, "status", OPTS);
    expect(groups).toHaveLength(1);
    // 脏数据 status 不在字典 → label 回退为原 value
    expect(groups[0].label).toBe("custom_xyz");
  });
});

describe("groupByTasks - priority（按优先级分组）", () => {
  it("groups by priority in P0→P3 order", () => {
    const tasks = [
      makeTask({ id: "a", priority: 3 }),
      makeTask({ id: "b", priority: 0 }),
      makeTask({ id: "c", priority: 1 }),
      makeTask({ id: "d", priority: 0 }),
    ];
    const groups = groupByTasks(tasks, "priority", OPTS);
    expect(groups.map((g) => g.label)).toEqual(["P0 紧急", "P1 高", "P3 低"]);
    const p0 = groups.find((g) => g.label === "P0 紧急")!;
    expect(p0.tasks.map((t) => t.id).sort()).toEqual(["b", "d"]);
  });

  it("filters out empty priority buckets", () => {
    const tasks = [
      makeTask({ id: "a", priority: 1 }),
      makeTask({ id: "b", priority: 1 }),
    ];
    const groups = groupByTasks(tasks, "priority", OPTS);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("P1 高");
  });
});

describe("groupByTasks - 通用", () => {
  it("returns single empty group for empty input on all modes", () => {
    (["none", "project", "status", "priority"] as TaskGroupKey[]).forEach((k) => {
      const groups = groupByTasks([], k, OPTS);
      expect(groups).toHaveLength(1);
      expect(groups[0].tasks).toEqual([]);
    });
  });

  it("does not mutate input array", () => {
    const tasks = [
      makeTask({ id: "a", project_id: "p1" }),
      makeTask({ id: "b", project_id: "p2" }),
    ];
    const snapshot = tasks.map((t) => t.id);
    groupByTasks(tasks, "project", OPTS);
    expect(tasks.map((t) => t.id)).toEqual(snapshot);
  });
});
