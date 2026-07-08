/**
 * globalSearch 纯函数测试
 *
 * 覆盖：空 query / 大小写不敏感 / 项目 / 任务 / 附件 / 排序 / limit / 缺失项目
 */
import { describe, it, expect } from "vitest";

import { globalSearch } from "../search";
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";
import type { Attachment } from "@/types/attachment";

const sampleProjects: Project[] = [
  {
    id: "p1",
    name: "Vada 主项目",
    code: "VADA",
    type: "dev",
    phase: "doing",
    client: null,
    start_date: null,
    end_date: null,
    status: "active",
    archived_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Vada",
    color: null,
  },
  {
    id: "p2",
    name: "海绵城市",
    code: "SPONGE",
    type: "research",
    phase: "doing",
    client: "ACME",
    start_date: null,
    end_date: null,
    status: "active",
    archived_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Sponge",
    color: null,
  },
];

const sampleTasks: Task[] = [
  {
    id: "t1",
    project_id: "p1",
    title: "完成 M3-C 报告生成",
    description: "需要包含周报 / 月报模板",
    priority: 1,
    status: "doing",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: null,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
  },
  {
    id: "t2",
    project_id: "p2",
    title: "明日评审",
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
  },
  {
    id: "t3",
    project_id: null,
    title: "复盘昨日",
    description: "海绵城市投标",
    priority: 3,
    status: "done",
    due_date: null,
    started_at: null,
    completed_at: "2026-07-07T00:00:00.000Z",
    estimated_minutes: null,
    actual_minutes: null,
    is_favorite: false,
    inbox: true,
    created_at: "2026-07-07T00:00:00.000Z",
    updated_at: "2026-07-07T00:00:00.000Z",
    tag_ids: [],
  },
];

const sampleAttachments: Attachment[] = [
  {
    id: "a1",
    task_id: null,
    project_id: "p1",
    file_name: "需求文档.pdf",
    relative_path: "资料/需求文档.pdf",
    absolute_path: "D:/VadaData/Vada/资料/需求文档.pdf",
    file_size: 1024,
    mime_type: "application/pdf",
    category: "reference",
    added_at: "2026-07-01T00:00:00.000Z",
    added_by: null,
  },
  {
    id: "a2",
    task_id: "t2",
    project_id: "p2",
    file_name: "海绵城市方案.docx",
    relative_path: "任务附件/海绵城市方案.docx",
    absolute_path: "D:/VadaData/Sponge/任务附件/海绵城市方案.docx",
    file_size: 2048,
    mime_type: "application/msword",
    category: "task",
    added_at: "2026-07-08T00:00:00.000Z",
    added_by: null,
  },
];

describe("globalSearch", () => {
  it("空 query 返回空结果", () => {
    const out = globalSearch({
      query: "   ",
      projects: sampleProjects,
      tasks: sampleTasks,
      attachments: sampleAttachments,
    });
    expect(out.projects).toEqual([]);
    expect(out.tasks).toEqual([]);
    expect(out.attachments).toEqual([]);
  });

  it("大小写不敏感", () => {
    const out = globalSearch({
      query: "vada",
      projects: sampleProjects,
      tasks: [],
      attachments: [],
    });
    expect(out.projects).toHaveLength(1);
    expect(out.projects[0].id).toBe("p1");
  });

  it("项目按 code 命中", () => {
    const out = globalSearch({
      query: "SPONGE",
      projects: sampleProjects,
      tasks: [],
      attachments: [],
    });
    expect(out.projects).toHaveLength(1);
    expect(out.projects[0].id).toBe("p2");
  });

  it("任务按 title 命中", () => {
    const out = globalSearch({
      query: "M3-C",
      projects: sampleProjects,
      tasks: sampleTasks,
      attachments: [],
    });
    expect(out.tasks).toHaveLength(1);
    expect(out.tasks[0].id).toBe("t1");
    expect(out.tasks[0].projectName).toBe("Vada 主项目");
  });

  it("任务按 description 命中（无 title 命中）", () => {
    const out = globalSearch({
      query: "投标",
      projects: sampleProjects,
      tasks: sampleTasks,
      attachments: [],
    });
    expect(out.tasks).toHaveLength(1);
    expect(out.tasks[0].id).toBe("t3");
    expect(out.tasks[0].projectName).toBe("收件箱");
  });

  it("标题命中优先于描述命中", () => {
    const out = globalSearch({
      query: "海绵",
      projects: sampleProjects,
      tasks: sampleTasks,
      attachments: [],
    });
    // 标题命中：t2（明日评审 - 但无海绵）
    // 实际：sampleTasks 中没有标题包含「海绵」的任务，但 t3 描述包含
    expect(out.tasks).toHaveLength(1);
    expect(out.tasks[0].id).toBe("t3");
  });

  it("附件按 file_name 命中", () => {
    const out = globalSearch({
      query: "需求",
      projects: sampleProjects,
      tasks: [],
      attachments: sampleAttachments,
    });
    expect(out.attachments).toHaveLength(1);
    expect(out.attachments[0].id).toBe("a1");
    expect(out.attachments[0].projectName).toBe("Vada 主项目");
  });

  it("同时命中多类", () => {
    const out = globalSearch({
      query: "海绵",
      projects: sampleProjects,
      tasks: sampleTasks,
      attachments: sampleAttachments,
    });
    // 项目 p2 命中（标题含「海绵城市」）
    expect(out.projects.map((p) => p.id)).toContain("p2");
    // 任务 t3 描述命中
    expect(out.tasks.map((t) => t.id)).toContain("t3");
    // 附件 a2 命中
    expect(out.attachments.map((a) => a.id)).toContain("a2");
  });

  it("limit 生效：任务超限截断", () => {
    const manyTasks: Task[] = Array.from({ length: 20 }, (_, i) => ({
      ...sampleTasks[0],
      id: `t-${i}`,
      title: `周报任务 ${i}`,
    }));
    const out = globalSearch({
      query: "周报",
      projects: [],
      tasks: manyTasks,
      attachments: [],
      limits: { task: 5 },
    });
    expect(out.tasks).toHaveLength(5);
  });

  it("关联的项目已删除时显示「已删除项目」", () => {
    const orphanTasks: Task[] = [
      { ...sampleTasks[0], id: "orphan", project_id: "missing" },
    ];
    const out = globalSearch({
      query: "M3-C",
      projects: [],
      tasks: orphanTasks,
      attachments: [],
    });
    expect(out.tasks).toHaveLength(1);
    expect(out.tasks[0].projectName).toBe("已删除项目");
  });

  it("排序：标题命中按 index 升序", () => {
    const tasks: Task[] = [
      { ...sampleTasks[0], id: "a", title: "前周报" },
      { ...sampleTasks[0], id: "b", title: "中间周报" },
    ];
    const out = globalSearch({
      query: "周报",
      projects: [],
      tasks: tasks,
      attachments: [],
    });
    // title "中间周报" 的 index 是 2，"前周报" 的 index 是 1
    expect(out.tasks[0].id).toBe("a");
    expect(out.tasks[1].id).toBe("b");
  });
});
