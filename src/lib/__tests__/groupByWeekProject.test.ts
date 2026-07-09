/**
 * groupByWeekProject 单元测试
 *
 * 覆盖：
 * - 空任务列表返回空树
 * - 单任务按 (year, week) 分组
 * - 多任务多周：年降序 + 周降序
 * - 收件箱任务（project_id = null）归入 "_inbox" 组
 * - 同周内项目按任务数降序
 * - 锚定日期用 due_date → started_at → created_at 兜底
 * - 无锚定日期任务归入兜底（1970-01-01）
 */
import { describe, it, expect } from "vitest";
import type { Task } from "@/types/task";
import {
  groupTasksByWeekProject,
  projectNameMapFromList,
} from "../groupByWeekProject";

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
    created_at: "2026-07-08T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
    ...overrides,
  };
}

describe("groupTasksByWeekProject", () => {
  it("空任务列表返回空树", () => {
    expect(groupTasksByWeekProject([])).toEqual([]);
  });

  it("单任务按 (year, week) 分组", () => {
    // 2026-07-08 是周三，ISO 周 = 第 28 周
    const tasks = [makeTask({ id: "t1", due_date: "2026-07-08T00:00:00.000Z" })];
    const tree = groupTasksByWeekProject(tasks);
    expect(tree).toHaveLength(1);
    expect(tree[0].year).toBe(2026);
    expect(tree[0].weeks[0].week).toBe(28);
    expect(tree[0].weeks[0].projects[0].projectId).toBe("p1");
    expect(tree[0].weeks[0].projects[0].tasks).toHaveLength(1);
  });

  it("多任务多周：年降序 + 周降序", () => {
    const tasks = [
      // 2025-12-29 周一 → 属于 2026 ISO W1（跨年周）
      makeTask({ id: "t1", due_date: "2025-12-29T00:00:00.000Z" }),
      // 2026-07-08 周三 → 2026 W28
      makeTask({ id: "t2", due_date: "2026-07-08T00:00:00.000Z" }),
      // 2025-12-15 周一 → 2025 W51
      makeTask({ id: "t3", due_date: "2025-12-15T00:00:00.000Z" }),
    ];
    const tree = groupTasksByWeekProject(tasks);
    // 跨年周归入新年：2026 出现两次（W28 + W1），2025 只有 W51
    expect(tree.map((y) => y.year)).toEqual([2026, 2025]);
    // 2026 年内：W28 在前（W1 在后）
    expect(tree[0].weeks.map((w) => w.week)).toEqual([28, 1]);
    // 2025 年内：W51
    expect(tree[1].weeks.map((w) => w.week)).toEqual([51]);
  });

  it("收件箱任务归入 '_inbox' 项目组", () => {
    const tasks = [
      makeTask({ id: "t1", project_id: null, due_date: "2026-07-08T00:00:00.000Z" }),
    ];
    const tree = groupTasksByWeekProject(tasks);
    expect(tree[0].weeks[0].projects).toHaveLength(1);
    expect(tree[0].weeks[0].projects[0].projectId).toBe("_inbox");
    expect(tree[0].weeks[0].projects[0].projectName).toBe("收件箱");
  });

  it("同周内项目按任务数降序", () => {
    const tasks = [
      makeTask({ id: "t1", project_id: "p1", due_date: "2026-07-08T00:00:00.000Z" }),
      makeTask({ id: "t2", project_id: "p2", due_date: "2026-07-08T00:00:00.000Z" }),
      makeTask({ id: "t3", project_id: "p2", due_date: "2026-07-08T00:00:00.000Z" }),
      makeTask({ id: "t4", project_id: "p2", due_date: "2026-07-08T00:00:00.000Z" }),
    ];
    const map = projectNameMapFromList([
      { id: "p1", name: "项目1" },
      { id: "p2", name: "项目2" },
    ]);
    const tree = groupTasksByWeekProject(tasks, map);
    expect(tree[0].weeks[0].projects).toHaveLength(2);
    // p2 (3 个) 排前面
    expect(tree[0].weeks[0].projects[0].projectId).toBe("p2");
    expect(tree[0].weeks[0].projects[0].tasks).toHaveLength(3);
    // p1 (1 个) 排后面
    expect(tree[0].weeks[0].projects[1].projectId).toBe("p1");
  });

  it("锚定日期用 due_date → started_at → created_at 兜底", () => {
    // 无 due_date 但有 started_at
    const tasks = [
      makeTask({
        id: "t1",
        due_date: null,
        started_at: "2026-07-08T00:00:00.000Z",
        created_at: "2025-01-01T00:00:00.000Z",
      }),
    ];
    const tree = groupTasksByWeekProject(tasks);
    // 用 started_at（2026 W28）而不是 created_at（2025 W1）
    expect(tree[0].year).toBe(2026);
    expect(tree[0].weeks[0].week).toBe(28);
  });

  it("无 due_date / started_at 的任务用 created_at 兜底", () => {
    const tasks = [
      makeTask({
        id: "t1",
        due_date: null,
        started_at: null,
        created_at: "2026-07-08T00:00:00.000Z",
      }),
    ];
    const tree = groupTasksByWeekProject(tasks);
    expect(tree[0].year).toBe(2026);
    expect(tree[0].weeks[0].week).toBe(28);
  });

  it("周标签包含中文 + 起止月日", () => {
    const tasks = [makeTask({ id: "t1", due_date: "2026-07-08T00:00:00.000Z" })];
    const tree = groupTasksByWeekProject(tasks);
    const label = tree[0].weeks[0].label;
    expect(label).toMatch(/^第 28 周 \(/);
    expect(label).toContain("~");
  });

  it("同周多项目 + 收件箱混合时，projectName 正确解析", () => {
    const tasks = [
      makeTask({ id: "t1", project_id: "p1", due_date: "2026-07-08T00:00:00.000Z" }),
      makeTask({ id: "t2", project_id: null, due_date: "2026-07-08T00:00:00.000Z" }),
    ];
    const map = projectNameMapFromList([{ id: "p1", name: "我的项目" }]);
    const tree = groupTasksByWeekProject(tasks, map);
    const projs = tree[0].weeks[0].projects;
    const p1 = projs.find((p) => p.projectId === "p1")!;
    const inbox = projs.find((p) => p.projectId === "_inbox")!;
    expect(p1.projectName).toBe("我的项目");
    expect(inbox.projectName).toBe("收件箱");
  });

  it("项目 id 不在 map 时显示「已删除项目」", () => {
    const tasks = [
      makeTask({ id: "t1", project_id: "p_unknown", due_date: "2026-07-08T00:00:00.000Z" }),
    ];
    const tree = groupTasksByWeekProject(tasks);
    expect(tree[0].weeks[0].projects[0].projectName).toBe("已删除项目");
  });

  it("monday/sunday 字段返回 YYYY-MM-DD 格式", () => {
    const tasks = [makeTask({ id: "t1", due_date: "2026-07-08T00:00:00.000Z" })];
    const tree = groupTasksByWeekProject(tasks);
    const w = tree[0].weeks[0];
    expect(w.monday).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(w.sunday).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // 2026-07-08 是周三，所在 ISO 周一 = 2026-07-06，周日 = 2026-07-12
    expect(w.monday).toBe("2026-07-06");
    expect(w.sunday).toBe("2026-07-12");
  });

  it("跨年周：2025-12-29 周一属于 2026 W1（ISO 规则）", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2025-12-29T00:00:00.000Z" }),
    ];
    const tree = groupTasksByWeekProject(tasks);
    // ISO 周规则：2025-12-29 是周一，属于 2026 W1
    expect(tree[0].year).toBe(2026);
    expect(tree[0].weeks[0].week).toBe(1);
  });
});
