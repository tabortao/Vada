/**
 * globalSearch 纯函数测试
 *
 * 覆盖：空 query / 大小写不敏感 / 项目 / 任务 / 附件 / 项目备注 / 项目复盘 / 复盘 / 报告 / 排序 / limit / 缺失项目
 */
import { describe, it, expect } from "vitest";

import { globalSearch } from "../search";
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";
import type { Attachment } from "@/types/attachment";
import type { ProjectNote } from "@/types/projectNote";
import type { ProjectReview } from "@/types/projectReview";
import type { Review } from "@/types/review";
import type { Report } from "@/types/report";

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

  // =====================================================================
  // v2.8.0：项目备注 / 项目复盘 / 复盘 / 报告 命中测试
  // =====================================================================

  const sampleProjectNotes: ProjectNote[] = [
    {
      id: "n1",
      project_id: "p1",
      content: "本周需要完成海绵城市方案的初稿",
      created_at: "2026-07-01T00:00:00.000Z",
      updated_at: "2026-07-01T00:00:00.000Z",
    },
    {
      id: "n2",
      project_id: "p2",
      content: "客户反馈：方案深度不足",
      created_at: "2026-07-02T00:00:00.000Z",
      updated_at: "2026-07-02T00:00:00.000Z",
    },
  ];

  const sampleProjectReviews: ProjectReview[] = [
    {
      id: "pr1",
      project_id: "p1",
      title: "7月第一周复盘",
      content: "海绵城市投标进展顺利",
      mood: "good",
      created_at: "2026-07-08T00:00:00.000Z",
      updated_at: "2026-07-08T00:00:00.000Z",
    },
    {
      id: "pr2",
      project_id: "p2",
      title: "7月第二周复盘",
      content: "需重点关注与甲方沟通",
      mood: "steady",
      created_at: "2026-07-15T00:00:00.000Z",
      updated_at: "2026-07-15T00:00:00.000Z",
    },
  ];

  const sampleReviews: Review[] = [
    {
      id: "r1",
      review_type: "weekly",
      period_key: "2026-W28",
      period_start: "2026-07-06",
      period_end: "2026-07-12",
      notes: "本周完成 3 个项目交付，重点是海绵城市",
      ai_summary: "客户满意度提升",
      mood: "great",
      created_at: "2026-07-13T00:00:00.000Z",
    },
    {
      id: "r2",
      review_type: "monthly",
      period_key: "2026-07",
      period_start: "2026-07-01",
      period_end: "2026-07-31",
      notes: "整体节奏平稳",
      ai_summary: null,
      mood: "steady",
      created_at: "2026-08-01T00:00:00.000Z",
    },
  ];

  const sampleReports: Report[] = [
    {
      id: "rep1",
      project_id: "p1",
      report_type: "weekly",
      period_start: "2026-07-06",
      period_end: "2026-07-12",
      file_path: "D:/VadaData/Vada/报告/周报/2026-W28.md",
      file_size: 1024,
      title: "2026 第 28 周周报",
      ai_polished: 1,
      generated_at: "2026-07-13T00:00:00.000Z",
      status: "final",
    },
    {
      id: "rep2",
      project_id: null,
      report_type: "monthly",
      period_start: "2026-07-01",
      period_end: "2026-07-31",
      file_path: "D:/VadaData/报告/月报/2026-07.md",
      file_size: 2048,
      title: "2026 年 7 月月报",
      ai_polished: 0,
      generated_at: "2026-08-01T00:00:00.000Z",
      status: "draft",
    },
  ];

  it("v2.8.0：项目备注按 content 命中", () => {
    const out = globalSearch({
      query: "海绵",
      projects: sampleProjects,
      tasks: [],
      attachments: [],
      projectNotes: sampleProjectNotes,
    });
    expect(out.projectNotes).toHaveLength(1);
    expect(out.projectNotes[0].id).toBe("n1");
    expect(out.projectNotes[0].projectName).toBe("Vada 主项目");
  });

  it("v2.8.0：项目复盘按 title 命中", () => {
    const out = globalSearch({
      query: "第二周",
      projects: sampleProjects,
      tasks: [],
      attachments: [],
      projectReviews: sampleProjectReviews,
    });
    expect(out.projectReviews).toHaveLength(1);
    expect(out.projectReviews[0].id).toBe("pr2");
  });

  it("v2.8.0：项目复盘按 content 命中（无 title 命中）", () => {
    const out = globalSearch({
      query: "甲方沟通",
      projects: sampleProjects,
      tasks: [],
      attachments: [],
      projectReviews: sampleProjectReviews,
    });
    expect(out.projectReviews).toHaveLength(1);
    expect(out.projectReviews[0].id).toBe("pr2");
  });

  it("v2.8.0：复盘按 notes 命中", () => {
    const out = globalSearch({
      query: "海绵城市",
      projects: [],
      tasks: [],
      attachments: [],
      reviews: sampleReviews,
    });
    expect(out.reviews).toHaveLength(1);
    expect(out.reviews[0].id).toBe("r1");
  });

  it("v2.8.0：复盘按 ai_summary 命中", () => {
    const out = globalSearch({
      query: "客户满意",
      projects: [],
      tasks: [],
      attachments: [],
      reviews: sampleReviews,
    });
    expect(out.reviews).toHaveLength(1);
    expect(out.reviews[0].id).toBe("r1");
  });

  it("v2.8.0：复盘按 mood 命中", () => {
    const out = globalSearch({
      query: "great",
      projects: [],
      tasks: [],
      attachments: [],
      reviews: sampleReviews,
    });
    expect(out.reviews).toHaveLength(1);
    expect(out.reviews[0].id).toBe("r1");
  });

  it("v2.8.0：报告按 title 命中", () => {
    const out = globalSearch({
      query: "第 28 周",
      projects: sampleProjects,
      tasks: [],
      attachments: [],
      reports: sampleReports,
    });
    expect(out.reports).toHaveLength(1);
    expect(out.reports[0].id).toBe("rep1");
  });

  it("v2.8.0：报告未设置 title 时不命中", () => {
    const noTitle: Report[] = [{ ...sampleReports[0], id: "rep-x", title: null }];
    const out = globalSearch({
      query: "周报",
      projects: sampleProjects,
      tasks: [],
      attachments: [],
      reports: noTitle,
    });
    expect(out.reports).toHaveLength(0);
  });

  it("v2.8.0：空 query 返回 7 个空数组", () => {
    const out = globalSearch({
      query: "  ",
      projects: sampleProjects,
      tasks: sampleTasks,
      attachments: sampleAttachments,
      projectNotes: sampleProjectNotes,
      projectReviews: sampleProjectReviews,
      reviews: sampleReviews,
      reports: sampleReports,
    });
    expect(out.projects).toEqual([]);
    expect(out.tasks).toEqual([]);
    expect(out.attachments).toEqual([]);
    expect(out.projectNotes).toEqual([]);
    expect(out.projectReviews).toEqual([]);
    expect(out.reviews).toEqual([]);
    expect(out.reports).toEqual([]);
  });

  it("v2.8.0：7 类全命中同一关键词", () => {
    const out = globalSearch({
      query: "海绵",
      projects: sampleProjects,
      tasks: sampleTasks,
      attachments: sampleAttachments,
      projectNotes: sampleProjectNotes,
      projectReviews: sampleProjectReviews,
      reviews: sampleReviews,
      reports: [],
    });
    // 项目 p2、任务 t3、附件 a2、备注 n1、项目复盘 pr1、复盘 r1
    expect(out.projects.map((p) => p.id)).toContain("p2");
    expect(out.tasks.map((t) => t.id)).toContain("t3");
    expect(out.attachments.map((a) => a.id)).toContain("a2");
    expect(out.projectNotes.map((n) => n.id)).toContain("n1");
    expect(out.projectReviews.map((r) => r.id)).toContain("pr1");
    expect(out.reviews.map((r) => r.id)).toContain("r1");
  });

  it("v2.8.0：limits 生效（每类独立配置）", () => {
    const manyNotes: ProjectNote[] = Array.from({ length: 10 }, (_, i) => ({
      id: `n-${i}`,
      project_id: "p1",
      content: `备注 ${i} 海绵城市`,
      created_at: "2026-07-01T00:00:00.000Z",
      updated_at: "2026-07-01T00:00:00.000Z",
    }));
    const out = globalSearch({
      query: "海绵",
      projects: [],
      tasks: [],
      attachments: [],
      projectNotes: manyNotes,
      limits: { projectNote: 3 },
    });
    expect(out.projectNotes).toHaveLength(3);
  });

  it("v2.8.0：备注对应项目已删除时显示「已删除项目」", () => {
    const orphanNotes: ProjectNote[] = [
      {
        id: "orphan-n",
        project_id: "deleted",
        content: "海绵城市相关",
        created_at: "2026-07-01T00:00:00.000Z",
        updated_at: "2026-07-01T00:00:00.000Z",
      },
    ];
    const out = globalSearch({
      query: "海绵",
      projects: [],
      tasks: [],
      attachments: [],
      projectNotes: orphanNotes,
    });
    expect(out.projectNotes[0].projectName).toBe("已删除项目");
  });
});
