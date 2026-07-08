import { describe, it, expect } from "vitest";

import { buildAiContext } from "../ai_context";
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";

const sampleProjects: Project[] = [
  {
    id: "p1",
    name: "Vada 主项目",
    code: "VADA",
    type: "dev",
    phase: "doing",
    client: "ACME",
    start_date: "2026-01-01",
    end_date: "2026-12-31",
    status: "active",
    archived_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Vada",
    color: "#5B5BD6",
  },
  {
    id: "p2",
    name: "已归档项目",
    code: "OLD",
    type: "research",
    phase: "done",
    client: null,
    start_date: "2024-01-01",
    end_date: "2024-12-31",
    status: "archived",
    archived_at: "2025-01-01T00:00:00.000Z",
    created_at: "2024-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Old",
    color: null,
  },
];

const now = new Date();
const yesterday = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();
const lastWeek = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();

const sampleTasks: Task[] = [
  {
    id: "t1",
    project_id: "p1",
    title: "完成 M3-C 报告生成",
    description: "需要包含周报 / 月报模板",
    priority: 0,
    status: "doing",
    due_date: yesterday,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: null,
    is_favorite: true,
    inbox: false,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
  },
  {
    id: "t2",
    project_id: "p1",
    title: "明日评审",
    description: null,
    priority: 2,
    status: "todo",
    due_date: tomorrow,
    started_at: null,
    completed_at: null,
    estimated_minutes: 30,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-08T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
  },
  {
    id: "t3",
    project_id: null,
    title: "收件箱任务",
    description: null,
    priority: 3,
    status: "done",
    due_date: lastWeek,
    started_at: null,
    completed_at: lastWeek,
    estimated_minutes: null,
    actual_minutes: 60,
    is_favorite: false,
    inbox: true,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-02T00:00:00.000Z",
    tag_ids: [],
  },
];

describe("buildAiContext", () => {
  it("标题包含「当前数据快照」", () => {
    const out = buildAiContext({ projects: [], tasks: [] });
    expect(out).toContain("## 当前数据快照");
  });

  it("只包含 active 状态的项目（不包含已归档）", () => {
    const out = buildAiContext({ projects: sampleProjects, tasks: [] });
    expect(out).toContain("Vada 主项目");
    expect(out).not.toContain("已归档项目");
    expect(out).toContain("共 1 个进行中");
  });

  it("空数据时显示「暂无」", () => {
    const out = buildAiContext({ projects: [], tasks: [] });
    expect(out).toContain("（暂无进行中的项目）");
    expect(out).toContain("（暂无任务）");
  });

  it("任务统计包含 4 个状态", () => {
    const out = buildAiContext({ projects: [], tasks: sampleTasks });
    expect(out).toMatch(/待办：\d+/);
    expect(out).toMatch(/进行中：\d+/);
    expect(out).toMatch(/已完成：\d+/);
    expect(out).toMatch(/已取消：\d+/);
  });

  it("检测到逾期任务", () => {
    const out = buildAiContext({ projects: [], tasks: sampleTasks });
    // t1 已逾期（due = yesterday, status = doing）
    expect(out).toMatch(/\*\*逾期：\d+\*\*/);
  });

  it("任务列表标注收件箱 / 截止 / 已完成 / 逾期", () => {
    const out = buildAiContext({ projects: sampleProjects, tasks: sampleTasks });
    // t1 来自 p1 关联到「Vada 主项目」
    expect(out).toContain("《Vada 主项目》");
    expect(out).toContain("【收件箱】");
    expect(out).toContain("[已完成]");
    expect(out).toContain("[逾期]");
  });

  it("任务列表截断长描述（>60 字符）", () => {
    const longDesc = "a".repeat(100);
    const tasks: Task[] = [
      { ...sampleTasks[0], description: longDesc },
    ];
    const out = buildAiContext({ projects: [], tasks });
    expect(out).toContain("…");
    expect(out).not.toContain("a".repeat(100));
  });

  it("按 maxTasks 限制数量", () => {
    const manyTasks: Task[] = Array.from({ length: 50 }, (_, i) => ({
      ...sampleTasks[0],
      id: `t-${i}`,
      title: `任务 ${i}`,
    }));
    const out = buildAiContext({ projects: [], tasks: manyTasks, maxTasks: 5 });
    expect(out).toContain("最近 5 条");
    // 应该有 5 行任务（每行以 "- [" 开头）
    const lines = out.split("\n").filter((l) => l.startsWith("- ["));
    expect(lines.length).toBe(5);
  });
});
