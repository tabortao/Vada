/**
 * 时间轴分组纯函数单元测试（v2.30.7）
 *
 * 覆盖 5 种分组模式：none / project / status / priority / tag（标签为时间轴新增维度）
 * + 空列表、收件箱置顶、状态 / 优先级字典顺序、空桶过滤、多标签任务、无标签兜底、不修改入参
 */
import { describe, it, expect } from "vitest";
import type { Task } from "@/types/task";
import { groupTimelineTasks, type TimelineGroupKey } from "@/lib/timelineGroup";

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

const PROJECTS = [
  { id: "p1", name: "项目A" },
  { id: "p2", name: "项目B" },
];

/** 状态选项（按 sort_order 升序） */
const STATUS_OPTIONS = [
  { value: "todo", label: "待办" },
  { value: "doing", label: "进行中" },
  { value: "done", label: "已完成" },
];

const TAGS = [
  { id: "tag-work", name: "工作" },
  { id: "tag-life", name: "生活" },
];

const OPTS = { projects: PROJECTS, statusOptions: STATUS_OPTIONS, tags: TAGS };

describe("groupTimelineTasks - none（不分组，默认）", () => {
  it("空输入返回单个空分组（UI 始终可渲染）", () => {
    const groups = groupTimelineTasks([], "none", OPTS);
    expect(groups).toHaveLength(1);
    expect(groups[0].tasks).toEqual([]);
  });

  it("返回单个分组，保持入参相对顺序", () => {
    const tasks = [
      makeTask({ id: "a", project_id: "p1" }),
      makeTask({ id: "b", project_id: null }),
      makeTask({ id: "c", project_id: "p2" }),
    ];
    const groups = groupTimelineTasks(tasks, "none", OPTS);
    expect(groups).toHaveLength(1);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
});

describe("groupTimelineTasks - project（按项目）", () => {
  it("收件箱置顶，其余按项目名升序", () => {
    const tasks = [
      makeTask({ id: "b", project_id: "p2" }),
      makeTask({ id: "inbox", project_id: null }),
      makeTask({ id: "a", project_id: "p1" }),
    ];
    const groups = groupTimelineTasks(tasks, "project", OPTS);
    expect(groups.map((g) => g.label)).toEqual(["收件箱", "项目A", "项目B"]);
    expect(groups[1].tasks.map((t) => t.id)).toEqual(["a"]);
  });

  it("已删除项目的 id 显示「已删除项目」兜底", () => {
    const tasks = [makeTask({ id: "x", project_id: "p-gone" })];
    const groups = groupTimelineTasks(tasks, "project", OPTS);
    expect(groups[0].label).toBe("已删除项目");
  });
});

describe("groupTimelineTasks - status / priority", () => {
  it("按状态字典顺序分组，空桶过滤", () => {
    const tasks = [
      makeTask({ id: "done1", status: "done" }),
      makeTask({ id: "todo1", status: "todo" }),
    ];
    const groups = groupTimelineTasks(tasks, "status", OPTS);
    expect(groups.map((g) => g.label)).toEqual(["待办", "已完成"]);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(["todo1"]);
  });

  it("按优先级 P0 → P3 分组，空桶过滤", () => {
    const tasks = [
      makeTask({ id: "p3", priority: 3 }),
      makeTask({ id: "p0", priority: 0 }),
    ];
    const groups = groupTimelineTasks(tasks, "priority", OPTS);
    expect(groups.map((g) => g.label)).toEqual(["P0 紧急", "P3 低"]);
    expect(groups.map((g) => g.tasks[0].id)).toEqual(["p0", "p3"]);
  });
});

describe("groupTimelineTasks - tag（按标签，时间轴新增）", () => {
  it("按标签顺序分组，多标签任务同时出现在各标签分组", () => {
    const tasks = [
      makeTask({ id: "both", tag_ids: ["tag-work", "tag-life"] }),
      makeTask({ id: "work", tag_ids: ["tag-work"] }),
      makeTask({ id: "none", tag_ids: [] }),
    ];
    const groups = groupTimelineTasks(tasks, "tag", OPTS);
    expect(groups.map((g) => g.label)).toEqual(["工作", "生活", "无标签"]);
    expect(groups[0].tasks.map((t) => t.id)).toEqual(["both", "work"]);
    expect(groups[1].tasks.map((t) => t.id)).toEqual(["both"]);
    expect(groups[2].tasks.map((t) => t.id)).toEqual(["none"]);
  });

  it("空标签桶被过滤", () => {
    const tasks = [makeTask({ id: "work", tag_ids: ["tag-work"] })];
    const groups = groupTimelineTasks(tasks, "tag", OPTS);
    expect(groups.map((g) => g.label)).toEqual(["工作"]);
  });

  it("只带已删除标签 id 的任务归入「无标签」", () => {
    const tasks = [
      makeTask({ id: "gone", tag_ids: ["tag-deleted"] }),
      makeTask({ id: "plain", tag_ids: [] }),
    ];
    const groups = groupTimelineTasks(tasks, "tag", OPTS);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("无标签");
    expect(groups[0].tasks.map((t) => t.id)).toEqual(["gone", "plain"]);
  });

  it("全部任务都带标签时不出现「无标签」分组", () => {
    const tasks = [makeTask({ id: "a", tag_ids: ["tag-life"] })];
    const groups = groupTimelineTasks(tasks, "tag", OPTS);
    expect(groups.map((g) => g.label)).toEqual(["生活"]);
  });
});

describe("groupTimelineTasks - 通用约束", () => {
  it("不修改入参数组 / 任务顺序", () => {
    const tasks = [
      makeTask({ id: "b", project_id: "p2" }),
      makeTask({ id: "a", project_id: "p1" }),
    ];
    const before = tasks.map((t) => t.id);
    groupTimelineTasks(tasks, "project", OPTS);
    expect(tasks.map((t) => t.id)).toEqual(before);
  });

  it("分组 key 唯一（可直接用作 React key）", () => {
    const tasks = [
      makeTask({ id: "a", tag_ids: ["tag-work"] }),
      makeTask({ id: "b", project_id: null }),
    ];
    const keys = (["none", "project", "status", "priority", "tag"] as TimelineGroupKey[]).flatMap(
      (k) => groupTimelineTasks(tasks, k, OPTS).map((g) => g.key),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });
});
