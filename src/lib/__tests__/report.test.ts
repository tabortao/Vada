import { describe, it, expect } from "vitest";

import {
  adhocRange,
  aggregateToValues,
  defaultTemplates,
  extractPlaceholderKeys,
  groupTasksByProject,
  monthOptions,
  monthlyPeriodKey,
  projectsToMarkdown,
  renderTemplate,
  reportPeriodRange,
  shiftMonth,
  shiftWeek,
  shiftYear,
  tasksToMarkdown,
  weekOptions,
  weeklyPeriodKey,
  yearOptions,
  yearlyPeriodKey,
} from "../report";
import type { ProjectSummary, ReportAggregate, TaskSummary } from "@/types/report";

describe("renderTemplate", () => {
  it("replaces known keys", () => {
    expect(
      renderTemplate("项目：{{name}}，完成率 {{rate}}%", {
        name: "Vada",
        rate: 85,
      }),
    ).toBe("项目：Vada，完成率 85%");
  });

  it("keeps unknown keys intact", () => {
    expect(renderTemplate("{{已知}} 和 {{未知}}", { 已知: "X" })).toBe(
      "X 和 {{未知}}",
    );
  });

  it("handles empty template", () => {
    expect(renderTemplate("", { a: 1 })).toBe("");
  });

  it("handles null and undefined as empty string", () => {
    expect(
      renderTemplate("[{{a}}][{{b}}]", {
        a: null as unknown as string,
        b: undefined,
      }),
    ).toBe("[][]");
  });

  it("replaces multiple occurrences of same key", () => {
    expect(
      renderTemplate("{{x}} and {{x}}", { x: "OK" }),
    ).toBe("OK and OK");
  });

  it("replaces boolean values", () => {
    expect(renderTemplate("{{flag}}", { flag: true })).toBe("true");
  });
});

describe("extractPlaceholderKeys", () => {
  it("extracts all unique keys in order", () => {
    const keys = extractPlaceholderKeys(
      "{{a}} {{b}} {{a}} {{c}} {{b}}",
    );
    expect(keys).toEqual(["a", "b", "c"]);
  });

  it("returns empty array for template without placeholders", () => {
    expect(extractPlaceholderKeys("hello world")).toEqual([]);
  });

  it("trims whitespace inside braces", () => {
    expect(extractPlaceholderKeys("{{ name }}")).toEqual(["name"]);
  });
});

describe("reportPeriodRange", () => {
  it("weekly range is 7 days inclusive (Mon to Sun)", () => {
    // 2026-07-08 是周三，所在周是 2026-07-06 (Mon) ~ 2026-07-12 (Sun)
    const r = reportPeriodRange("weekly", new Date(2026, 6, 8));
    expect(r.start).toBe("2026-07-06");
    expect(r.end).toBe("2026-07-12");
  });

  it("monthly range covers full month", () => {
    const r = reportPeriodRange("monthly", new Date(2026, 1, 15)); // Feb
    expect(r.start).toBe("2026-02-01");
    expect(r.end).toBe("2026-02-28");
  });

  it("monthly range handles 31-day months", () => {
    const r = reportPeriodRange("monthly", new Date(2026, 0, 15)); // Jan
    expect(r.start).toBe("2026-01-01");
    expect(r.end).toBe("2026-01-31");
  });

  it("yearly range is full year", () => {
    const r = reportPeriodRange("yearly", new Date(2026, 6, 8));
    expect(r.start).toBe("2026-01-01");
    expect(r.end).toBe("2026-12-31");
  });

  it("adhoc defaults to last 7 days", () => {
    // 2026-07-08 - 6 = 2026-07-02，区间 [02,08] 共 7 天（含首尾）
    const r = reportPeriodRange("adhoc", new Date(2026, 6, 8));
    expect(r.start).toBe("2026-07-02");
    expect(r.end).toBe("2026-07-08");
  });
});

describe("periodKey generators", () => {
  it("weeklyPeriodKey returns ISO format", () => {
    // 2026-07-08 是周三，对应 ISO 2026-W28
    expect(weeklyPeriodKey(new Date(2026, 6, 8))).toBe("2026-W28");
  });

  it("monthlyPeriodKey returns YYYY-MM", () => {
    expect(monthlyPeriodKey(new Date(2026, 6, 8))).toBe("2026-07");
  });

  it("yearlyPeriodKey returns YYYY", () => {
    expect(yearlyPeriodKey(new Date(2026, 6, 8))).toBe("2026");
  });
});

// =============================================================================
// T-1027 时间范围选项（v2.4.0）
// =============================================================================

describe("shiftWeek", () => {
  it("returns same week's Monday when n=0", () => {
    // 2026-07-08 是周三，所在周 Monday = 2026-07-06
    const r = shiftWeek(new Date(2026, 6, 8), 0);
    expect(dateParts(r)).toEqual({ y: 2026, m: 7, d: 6 });
  });

  it("shifts backward by N weeks", () => {
    // n=-1 → 上一周 Monday = 2026-06-29
    const r = shiftWeek(new Date(2026, 6, 8), -1);
    expect(dateParts(r)).toEqual({ y: 2026, m: 6, d: 29 });
  });
});

describe("shiftMonth", () => {
  it("shifts forward by 1 month", () => {
    const r = shiftMonth(new Date(2026, 6, 8), 1);
    expect(dateParts(r)).toEqual({ y: 2026, m: 8, d: 8 });
  });

  it("shifts backward by 1 month", () => {
    const r = shiftMonth(new Date(2026, 6, 8), -1);
    expect(dateParts(r)).toEqual({ y: 2026, m: 6, d: 8 });
  });
});

describe("shiftYear", () => {
  it("shifts forward by 1 year", () => {
    const r = shiftYear(new Date(2026, 6, 8), 1);
    expect(dateParts(r)).toEqual({ y: 2027, m: 7, d: 8 });
  });

  it("shifts backward by 1 year", () => {
    const r = shiftYear(new Date(2026, 6, 8), -1);
    expect(dateParts(r)).toEqual({ y: 2025, m: 7, d: 8 });
  });
});

/** 提取本地时区的 Y/M/D（避免时区敏感的 ISO 转换） */
function dateParts(d: Date): { y: number; m: number; d: number } {
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
}

describe("weekOptions", () => {
  it("returns 12 options by default", () => {
    expect(weekOptions(new Date(2026, 6, 8)).length).toBe(12);
  });

  it("first option is current week", () => {
    const opts = weekOptions(new Date(2026, 6, 8));
    expect(opts[0].key).toBe("2026-W28");
    expect(opts[0].start).toBe("2026-07-06");
    expect(opts[0].end).toBe("2026-07-12");
  });
});

describe("monthOptions", () => {
  it("returns 12 options by default", () => {
    expect(monthOptions(new Date(2026, 6, 8)).length).toBe(12);
  });

  it("first option is current month", () => {
    const opts = monthOptions(new Date(2026, 6, 8));
    expect(opts[0].key).toBe("2026-07");
    expect(opts[0].start).toBe("2026-07-01");
    expect(opts[0].end).toBe("2026-07-31");
  });
});

describe("yearOptions", () => {
  it("returns 7 options by default (radius=3)", () => {
    expect(yearOptions(new Date(2026, 6, 8)).length).toBe(7);
  });

  it("includes current year and ±3", () => {
    const opts = yearOptions(new Date(2026, 6, 8));
    const keys = opts.map((o) => o.key);
    expect(keys).toContain("2023");
    expect(keys).toContain("2026");
    expect(keys).toContain("2029");
  });
});

// =============================================================================
// T-1027 adhocRange + aggregateToValues（v2.4.0）
// =============================================================================

describe("adhocRange", () => {
  it("accepts Date inputs", () => {
    expect(
      adhocRange(new Date(2026, 6, 1), new Date(2026, 6, 7)),
    ).toEqual({ start: "2026-07-01", end: "2026-07-07" });
  });

  it("accepts string inputs", () => {
    expect(adhocRange("2026-07-01", "2026-07-07")).toEqual({
      start: "2026-07-01",
      end: "2026-07-07",
    });
  });

  it("returns null when start > end", () => {
    expect(adhocRange("2026-07-10", "2026-07-01")).toBeNull();
  });

  it("returns null when inputs are empty/null", () => {
    expect(adhocRange(null, "2026-07-01")).toBeNull();
    expect(adhocRange("2026-07-01", "")).toBeNull();
  });
});

describe("tasksToMarkdown", () => {
  it("returns '无' for empty array", () => {
    expect(tasksToMarkdown([])).toBe("无");
  });

  it("formats tasks with emoji and project name", () => {
    const tasks: TaskSummary[] = [
      { id: "1", title: "写文档", status: "done", priority: "high", project_name: "Vada" },
      { id: "2", title: "审代码", status: "doing", priority: "normal" },
    ];
    expect(tasksToMarkdown(tasks)).toBe(
      "1. ✅ 写文档（Vada）\n2. 🔄 审代码",
    );
  });

  it("disables emoji when statusEmoji=false", () => {
    const tasks: TaskSummary[] = [{ id: "1", title: "X", status: "done", priority: "low" }];
    expect(tasksToMarkdown(tasks, { statusEmoji: false })).toBe("1. X");
  });
});

function makeAggregate(over: Partial<ReportAggregate> = {}): ReportAggregate {
  return {
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    report_type: "weekly",
    report_type_label: "周报",
    report_period: "2026-W28",
    generated_at: "2026-07-12T10:00:00Z",
    author: "我",
    completed_tasks: [],
    in_progress_tasks: [],
    new_tasks: [],
    overdue_tasks: [],
    next_plan_tasks: [],
    task_total: 0,
    task_completed: 0,
    completion_rate: 0,
    focus_total_minutes: 0,
    focus_session_count: 0,
    focus_avg_minutes: 0,
    energy_avg: 0,
    energy_max_day: null,
    energy_min_day: null,
    project: null,
    // v2.5.2 / T-1033：项目集（全局模式返回所有 active 项目）
    projects: [],
    contract_amount: 0,
    received_amount: 0,
    pending_amount: 0,
    received_rate: 0,
    // v2.5.5 (T-1038) 收件箱时间统计（默认值 0，老 payload 向后兼容）
    inbox_focus_minutes: 0,
    inbox_focus_share: 0,
    ...over,
  };
}

describe("aggregateToValues", () => {
  it("maps scalar fields", () => {
    const v = aggregateToValues(
      makeAggregate({
        task_total: 10,
        task_completed: 7,
        completion_rate: 70,
        focus_total_minutes: 120,
        energy_avg: 4.2,
      }),
    );
    expect(v["总任务数"]).toBe(10);
    expect(v["完成任务数"]).toBe(7);
    expect(v["完成率"]).toBe("70.0%");
    expect(v["专注总时长"]).toBe("120 分钟");
    expect(v["能量均值"]).toBe("4.2");
  });

  it("serializes Vec tasks to multi-line Markdown", () => {
    const v = aggregateToValues(
      makeAggregate({
        completed_tasks: [
          { id: "1", title: "A", status: "done", priority: "high" },
          { id: "2", title: "B", status: "done", priority: "normal" },
        ],
      }),
    );
    expect(v["本周完成任务列表"]).toBe("1. ✅ A\n2. ✅ B");
  });

  it("uses '无' as empty fallback for Vec", () => {
    const v = aggregateToValues(makeAggregate());
    expect(v["本周完成任务列表"]).toBe("无");
    expect(v["进行中任务列表"]).toBe("无");
    expect(v["逾期任务列表"]).toBe("无");
    expect(v["下周计划列表"]).toBe("无");
  });

  it("expands project Option to project fields", () => {
    const v = aggregateToValues(
      makeAggregate({
        project: { id: "p1", name: "Vada 项目", phase: "施工配合", progress: 75 },
        contract_amount: 10000,
        received_amount: 6000,
        pending_amount: 4000,
        received_rate: 60,
      }),
    );
    expect(v["项目名称"]).toBe("Vada 项目");
    expect(v["项目阶段"]).toBe("施工配合");
    expect(v["项目完成率"]).toBe("75.0");
    expect(v["合同金额"]).toBe("10000.00");
    expect(v["已收款"]).toBe("6000.00");
    expect(v["待收款"]).toBe("4000.00");
    expect(v["收款率"]).toBe("60.0%");
  });

  it("returns empty strings when project is None", () => {
    const v = aggregateToValues(makeAggregate({ project: null }));
    expect(v["项目名称"]).toBe("");
    expect(v["项目阶段"]).toBe("");
    expect(v["项目完成率"]).toBe("0.0");
  });

  it("exposes 报告周期 / 报告类型 / 生成日期 / 作者", () => {
    const v = aggregateToValues(makeAggregate());
    expect(v["报告周期"]).toBe("2026-W28");
    expect(v["报告类型"]).toBe("周报");
    expect(v["生成日期"]).toBe("2026-07-12T10:00:00Z");
    expect(v["作者"]).toBe("我");
  });
});

// =============================================================================
// T-1033 / v2.5.2：项目集占位符（多项目全局模式）
// =============================================================================

describe("projectsToMarkdown", () => {
  it("returns '无' for empty array", () => {
    expect(projectsToMarkdown([])).toBe("无");
  });

  it("returns '无' for null / undefined input", () => {
    expect(projectsToMarkdown(null as unknown as ProjectSummary[])).toBe("无");
    expect(
      projectsToMarkdown(undefined as unknown as ProjectSummary[]),
    ).toBe("无");
  });

  it("formats multiple projects with phase + progress", () => {
    const projects: ProjectSummary[] = [
      { id: "p1", name: "海绵城市", phase: "施工配合", progress: 75 },
      { id: "p2", name: "生活", phase: "日常", progress: 50 },
    ];
    expect(projectsToMarkdown(projects)).toBe(
      "- 海绵城市 · 施工配合 · 完成率 75.0%\n- 生活 · 日常 · 完成率 50.0%",
    );
  });

  it("omits phase segment when phase is null", () => {
    const projects: ProjectSummary[] = [
      { id: "p1", name: "独行侠", phase: null, progress: 100 },
    ];
    expect(projectsToMarkdown(projects)).toBe("- 独行侠 · 完成率 100.0%");
  });

  it("progress 0.0 renders as '0.0%'", () => {
    const projects: ProjectSummary[] = [
      { id: "p1", name: "新项目", phase: "立项", progress: 0 },
    ];
    expect(projectsToMarkdown(projects)).toBe("- 新项目 · 立项 · 完成率 0.0%");
  });
});

describe("aggregateToValues with projects", () => {
  it("exposes 项目集 key mapped from projects Vec", () => {
    const v = aggregateToValues(
      makeAggregate({
        projects: [
          { id: "p1", name: "海绵", phase: "施工", progress: 80 },
          { id: "p2", name: "生活", phase: "日常", progress: 60 },
        ],
      }),
    );
    expect(v["项目集"]).toBe(
      "- 海绵 · 施工 · 完成率 80.0%\n- 生活 · 日常 · 完成率 60.0%",
    );
  });

  it("exposes 项目集 = '无' when projects is empty (global mode no projects)", () => {
    const v = aggregateToValues(makeAggregate({ projects: [] }));
    expect(v["项目集"]).toBe("无");
  });

  it("exposes 项目集 = '无' when projects is undefined (backward compat)", () => {
    // 后端旧版本（v2.5.1 之前）没有 projects 字段，类型上是 undefined
    // v2.5.2 默认值兜底 → "无"
    const agg = makeAggregate();
    // @ts-expect-error 模拟老版本后端返回无 projects 字段
    delete agg.projects;
    const v = aggregateToValues(agg);
    expect(v["项目集"]).toBe("无");
  });
});

describe("defaultTemplates exposes 项目集 placeholder", () => {
  it("weekly / monthly / yearly / adhoc 模板都包含 {{项目集}}", () => {
    expect(extractPlaceholderKeys(defaultTemplates.weekly)).toContain("项目集");
    expect(extractPlaceholderKeys(defaultTemplates.monthly)).toContain("项目集");
    expect(extractPlaceholderKeys(defaultTemplates.yearly)).toContain("项目集");
    expect(extractPlaceholderKeys(defaultTemplates.adhoc)).toContain("项目集");
  });

  it("risk 模板允许不含 {{项目集}}（v2.5.2 暂不扩展）", () => {
    // 风险扫描关注逾期任务，不强求项目集；如需可后续扩展
    expect(extractPlaceholderKeys(defaultTemplates.risk)).not.toContain(
      "项目集",
    );
  });

  it("项目集占位符可被 renderTemplate 替换", () => {
    const tpl = "## 项目集\n\n{{项目集}}\n";
    const out = renderTemplate(tpl, {
      项目集: "- 海绵 · 施工 · 完成率 80.0%\n- 生活 · 日常 · 完成率 60.0%",
    });
    expect(out).toBe(
      "## 项目集\n\n- 海绵 · 施工 · 完成率 80.0%\n- 生活 · 日常 · 完成率 60.0%\n",
    );
  });

  /**
   * v2.5.4 (T-1037)：4 套模板必须提供「项目集」段
   * 用户的诉求是"项目完成情况/完成率/用时/占比"在模板里有显著位置。
   * 这里只断言段名（中文标题）出现即可，避免模板正文小改后频繁调整测试。
   */
  it("weekly 模板含「## 项目集」段", () => {
    expect(defaultTemplates.weekly).toContain("## 项目集");
  });
  it("monthly 模板含「## 项目状态」段（项目集别名）", () => {
    expect(defaultTemplates.monthly).toContain("## 项目状态");
  });
  it("yearly 模板含「## 项目集」段", () => {
    expect(defaultTemplates.yearly).toContain("## 项目集");
  });
  it("adhoc 模板含「## 项目集」段", () => {
    expect(defaultTemplates.adhoc).toContain("## 项目集");
  });
});

// =============================================================================
// T-1037 / v2.5.4：projectsToMarkdown 增强格式（任务数 / 用时 / 占比 / 子任务）
// =============================================================================

describe("projectsToMarkdown - enhanced (v2.5.4)", () => {
  it("全局模式渲染 task_completed / task_total / focus_minutes / focus_share", () => {
    const projects: ProjectSummary[] = [
      {
        id: "p1",
        name: "海绵",
        phase: "施工",
        progress: 62.5,
        task_completed: 5,
        task_total: 8,
        focus_minutes: 90,
        focus_share: 35.0,
      },
    ];
    expect(projectsToMarkdown(projects)).toBe(
      "- 海绵 · 施工 · 5/8 · 完成率 62.5% · 用时 1 小时 30 分钟 · 占比 35.0%",
    );
  });

  it("全局模式 focus_minutes < 60 渲染为「N 分钟」", () => {
    const projects: ProjectSummary[] = [
      {
        id: "p1",
        name: "小项目",
        phase: "立项",
        progress: 50,
        task_completed: 1,
        task_total: 2,
        focus_minutes: 30,
        focus_share: 100,
      },
    ];
    expect(projectsToMarkdown(projects)).toBe(
      "- 小项目 · 立项 · 1/2 · 完成率 50.0% · 用时 30 分钟 · 占比 100.0%",
    );
  });

  it("task_total=0 时省略「已完成/总数」段", () => {
    const projects: ProjectSummary[] = [
      {
        id: "p1",
        name: "冷项目",
        phase: "归档",
        progress: 100,
        task_completed: 0,
        task_total: 0,
        focus_minutes: 0,
        focus_share: 0,
      },
    ];
    // 无 task 段 + 无 time 段
    expect(projectsToMarkdown(projects)).toBe("- 冷项目 · 归档 · 完成率 100.0%");
  });

  it("focus_minutes=0 时省略「用时」段", () => {
    const projects: ProjectSummary[] = [
      {
        id: "p1",
        name: "新项目",
        phase: "立项",
        progress: 0,
        task_completed: 0,
        task_total: 1,
        focus_minutes: 0,
        focus_share: 0,
      },
    ];
    expect(projectsToMarkdown(projects)).toBe(
      "- 新项目 · 立项 · 0/1 · 完成率 0.0%",
    );
  });

  it("focus_minutes 整小时不带「0 分钟」尾巴", () => {
    const projects: ProjectSummary[] = [
      {
        id: "p1",
        name: "大块",
        phase: null,
        progress: 100,
        task_completed: 2,
        task_total: 2,
        focus_minutes: 120,
        focus_share: 100,
      },
    ];
    expect(projectsToMarkdown(projects)).toBe(
      "- 大块 · 2/2 · 完成率 100.0% · 用时 2 小时 · 占比 100.0%",
    );
  });

  it("单项目模式省略「占比」段", () => {
    const projects: ProjectSummary[] = [
      {
        id: "p1",
        name: "单项目",
        phase: "施工",
        progress: 80,
        task_completed: 4,
        task_total: 5,
        focus_minutes: 60,
        focus_share: 100, // 100 也省略
      },
    ];
    expect(projectsToMarkdown(projects, { mode: "single" })).toBe(
      "- 单项目 · 施工 · 4/5 · 完成率 80.0% · 用时 1 小时",
    );
  });

  it("传入 taskByProject 时在项目下挂载「已完成 / 进行中」子任务列表", () => {
    const completed: TaskSummary[] = [
      { id: "t1", title: "画图", status: "done", priority: "high" },
      { id: "t2", title: "出图", status: "done", priority: "normal" },
    ];
    const inProgress: TaskSummary[] = [
      { id: "t3", title: "校对", status: "doing", priority: "low" },
    ];
    const taskByProject = {
      get: (pid: string) =>
        pid === "p1" ? { completed, in_progress: inProgress } : undefined,
    };
    const projects: ProjectSummary[] = [
      {
        id: "p1",
        name: "海绵",
        phase: "施工",
        progress: 60,
        task_completed: 2,
        task_total: 3,
        focus_minutes: 90,
        focus_share: 100,
      },
    ];
    const out = projectsToMarkdown(projects, {
      mode: "single",
      taskByProject,
    });
    // 期望：第一行是项目头，后续缩进列出子任务
    expect(out).toContain("- 海绵 · 施工 · 2/3 · 完成率 60.0% · 用时 1 小时 30 分钟");
    expect(out).toContain("  - 已完成（2）：");
    expect(out).toContain("    - ✅ 画图");
    expect(out).toContain("    - ✅ 出图");
    expect(out).toContain("  - 进行中（1）：");
    expect(out).toContain("    - 🔄 校对");
  });

  it("taskByProject 对应项目无任务时不渲染子列表", () => {
    const taskByProject = {
      get: () => undefined,
    };
    const projects: ProjectSummary[] = [
      {
        id: "p1",
        name: "空项目",
        phase: "立项",
        progress: 0,
        task_completed: 0,
        task_total: 0,
        focus_minutes: 0,
        focus_share: 0,
      },
    ];
    expect(projectsToMarkdown(projects, { taskByProject })).toBe(
      "- 空项目 · 立项 · 完成率 0.0%",
    );
  });
});

describe("groupTasksByProject (v2.5.4)", () => {
  it("按 project_id 分组 completed / in_progress，忽略 project_id=null", () => {
    const agg = makeAggregate({
      completed_tasks: [
        { id: "t1", title: "A", status: "done", priority: "high", project_id: "p1" },
        { id: "t2", title: "B", status: "done", priority: "high", project_id: "p2" },
        { id: "t3", title: "inbox 完成", status: "done", priority: "low", project_id: null },
      ],
      in_progress_tasks: [
        { id: "t4", title: "C", status: "doing", priority: "normal", project_id: "p1" },
        { id: "t5", title: "inbox 进行中", status: "doing", priority: "low", project_id: null },
      ],
    });
    // groupTasksByProject 已通过顶部 import 引入
    const grp = groupTasksByProject(agg);
    const p1 = grp.get("p1");
    const p2 = grp.get("p2");
    const pInbox = grp.get("");
    expect(p1?.completed.map((t) => t.title)).toEqual(["A"]);
    expect(p1?.in_progress.map((t) => t.title)).toEqual(["C"]);
    expect(p2?.completed.map((t) => t.title)).toEqual(["B"]);
    expect(p2?.in_progress).toEqual([]);
    expect(pInbox).toBeUndefined();
  });
});

describe("aggregateToValues with taskByProject (v2.5.4)", () => {
  it("项目集渲染时挂载子任务列表", () => {
    const v = aggregateToValues(
      makeAggregate({
        project: { id: "p1", name: "海绵", phase: "施工", progress: 60 },
        projects: [
          {
            id: "p1",
            name: "海绵",
            phase: "施工",
            progress: 60,
            task_completed: 2,
            task_total: 3,
            focus_minutes: 90,
            focus_share: 100,
          },
        ],
        completed_tasks: [
          { id: "t1", title: "画图", status: "done", priority: "high", project_id: "p1" },
          { id: "t2", title: "出图", status: "done", priority: "high", project_id: "p1" },
        ],
        in_progress_tasks: [
          { id: "t3", title: "校对", status: "doing", priority: "normal", project_id: "p1" },
        ],
      }),
    );
    const projMd = v["项目集"] as string;
    expect(projMd).toContain("- 海绵 · 施工 · 2/3 · 完成率 60.0% · 用时 1 小时 30 分钟");
    expect(projMd).toContain("  - 已完成（2）：");
    expect(projMd).toContain("    - ✅ 画图");
    expect(projMd).toContain("    - ✅ 出图");
    expect(projMd).toContain("  - 进行中（1）：");
    expect(projMd).toContain("    - 🔄 校对");
  });
});

// =============================================================================
// T-1038 / v2.5.5：收件箱时间占比占位符
// =============================================================================

describe("aggregateToValues with inbox (v2.5.5)", () => {
  it("收件箱 0 分钟时占位符 = '0 分钟' / '0.0%' / 用时占比='无'", () => {
    const v = aggregateToValues(
      makeAggregate({
        inbox_focus_minutes: 0,
        inbox_focus_share: 0,
        projects: [],
      }),
    );
    expect(v["收件箱用时"]).toBe("0 分钟");
    expect(v["收件箱时间占比"]).toBe("0.0%");
    expect(v["用时占比"]).toBe("无");
  });

  it("收件箱 + 单项目时用时占比按降序排列", () => {
    const v = aggregateToValues(
      makeAggregate({
        inbox_focus_minutes: 30, // 收件箱 30 分钟
        inbox_focus_share: 30.0,
        projects: [
          {
            id: "p1",
            name: "Vada",
            phase: "开发",
            progress: 50,
            focus_minutes: 70, // 项目 70 分钟
            focus_share: 70.0,
          },
        ],
      }),
    );
    expect(v["收件箱用时"]).toBe("30 分钟");
    expect(v["收件箱时间占比"]).toBe("30.0%");
    // Vada 70% > 收件箱 30% → Vada 在前
    expect(v["用时占比"]).toBe(
      "- Vada: 70.0%（1 小时 10 分钟）\n- 收件箱: 30.0%（30 分钟）",
    );
  });

  it("收件箱 + 多项目 + 整小时用时（无 0 分钟尾巴）", () => {
    const v = aggregateToValues(
      makeAggregate({
        inbox_focus_minutes: 60, // 1 小时
        inbox_focus_share: 20.0,
        projects: [
          {
            id: "p1",
            name: "Vada",
            phase: null,
            progress: 100,
            focus_minutes: 120, // 2 小时
            focus_share: 40.0,
          },
          {
            id: "p2",
            name: "生活",
            phase: "日常",
            progress: 80,
            focus_minutes: 120, // 2 小时
            focus_share: 40.0,
          },
        ],
      }),
    );
    // 排序：Vada 40% / 生活 40% / 收件箱 20%
    expect(v["用时占比"]).toBe(
      "- Vada: 40.0%（2 小时）\n- 生活: 40.0%（2 小时）\n- 收件箱: 20.0%（1 小时）",
    );
  });

  it("focus_minutes=0 的项目在用时占比中省略", () => {
    const v = aggregateToValues(
      makeAggregate({
        inbox_focus_minutes: 60,
        inbox_focus_share: 50.0,
        projects: [
          {
            id: "p1",
            name: "活跃",
            phase: "施工",
            progress: 80,
            focus_minutes: 60,
            focus_share: 50.0,
          },
          {
            id: "p2",
            name: "闲置",
            phase: "归档",
            progress: 100,
            focus_minutes: 0, // 无专注
            focus_share: 0,
          },
        ],
      }),
    );
    // 闲置项目省略；活跃 + 收件箱 各占 50%（顺序由 stable sort 决定，仅断言内容）
    const md = v["用时占比"] as string;
    expect(md).toContain("活跃: 50.0%（1 小时）");
    expect(md).toContain("收件箱: 50.0%（1 小时）");
    expect(md).not.toContain("闲置");
  });

  it("inbox_focus_minutes / share 缺失时（老 payload）默认 0", () => {
    const agg = makeAggregate({ projects: [] });
    // 模拟 v2.5.4 之前的后端 payload（字段是 optional，设为 undefined 即可走兜底）
    agg.inbox_focus_minutes = undefined;
    agg.inbox_focus_share = undefined;
    const v = aggregateToValues(agg);
    expect(v["收件箱用时"]).toBe("0 分钟");
    expect(v["收件箱时间占比"]).toBe("0.0%");
    expect(v["用时占比"]).toBe("无");
  });

  it("模板中的 {{用时占比}} / {{收件箱用时}} / {{收件箱时间占比}} 都能被替换", () => {
    const tpl = `## 用时占比

{{用时占比}}

> 收件箱：{{收件箱用时}}（{{收件箱时间占比}}）
`;
    const v = aggregateToValues(
      makeAggregate({
        inbox_focus_minutes: 30,
        inbox_focus_share: 30.0,
        projects: [
          {
            id: "p1",
            name: "Vada",
            phase: null,
            progress: 100,
            focus_minutes: 70,
            focus_share: 70.0,
          },
        ],
      }),
    );
    const out = renderTemplate(tpl, v);
    expect(out).toContain("- Vada: 70.0%（1 小时 10 分钟）");
    expect(out).toContain("- 收件箱: 30.0%（30 分钟）");
    expect(out).toContain("> 收件箱：30 分钟（30.0%）");
  });
});

describe("defaultTemplates exposes v2.5.5 inbox placeholders", () => {
  it("weekly / monthly / yearly / adhoc 模板都包含 {{用时占比}} / {{收件箱用时}} / {{收件箱时间占比}}", () => {
    for (const t of ["weekly", "monthly", "yearly", "adhoc"] as const) {
      const keys = extractPlaceholderKeys(defaultTemplates[t]);
      expect(keys).toContain("用时占比");
      expect(keys).toContain("收件箱用时");
      expect(keys).toContain("收件箱时间占比");
    }
  });
});
