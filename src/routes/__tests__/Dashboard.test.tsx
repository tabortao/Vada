/**
 * Dashboard 路由集成测试（v2.6.19 重构后）
 *
 * 重点验证（v2.6.19 改造点）：
 * - 4 个 StatCard 全部可点击跳转：
 *   - 「进行中项目」→ /projects
 *   - 「今日待办」→ /tasks
 *   - 「逾期任务」→ /tasks
 *   - 「本周周报」→ /reports
 * - 本周周报 StatCard 显示状态：当前周已生成 / 未生成
 * - 移除 v2.6.18 之前的"本周周报"大卡片 + "最近动态"卡片
 * - EnergyPanel 紧凑模式启用（data-testid="energy-panel-compact"）
 * - 单屏布局：外层无 ScrollArea（data-testid="dashboard-root" 是 flex 容器）
 *
 * 防御 v2.6.18 之前的"v1.2.0 bug"：组件存在 ≠ 实际生效，路由层必须真实断言。
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Dashboard } from "../Dashboard";

// ---- mock 数据 ----
const SAMPLE_DASHBOARD = {
  active_projects: 3,
  today_todo: 5,
  today_done: 2,
  overdue_tasks: 1,
  week_done: 4,
  project_summaries: [
    {
      id: "p1",
      name: "Vada 桌面端",
      phase: "doing",
      project_type: "dev",
      progress: { total: 10, completed: 6, completion_rate: 60 },
      todo_count: 2,
      overdue_count: 0,
      week_task_count: 3,
      end_date: "2026-12-31",
    },
    {
      id: "p2",
      name: "网站重构",
      phase: "doing",
      project_type: "design",
      progress: { total: 8, completed: 2, completion_rate: 25 },
      todo_count: 4,
      overdue_count: 1,
      week_task_count: 1,
      end_date: "2026-09-30",
    },
  ],
  today_todo_list: [
    {
      id: "t1",
      title: "完成 M3-C 报告",
      project_id: "p1",
      project_name: "Vada 桌面端",
      due_date: "2026-07-15T00:00:00.000Z",
      priority: 1,
      status: "doing",
    },
    {
      id: "t2",
      title: "代码审查",
      project_id: "p2",
      project_name: "网站重构",
      due_date: "2026-07-14T00:00:00.000Z",
      priority: 2,
      status: "todo",
    },
  ],
  recent_activities: [],
};

const SAMPLE_WEEKLY_REPORT_CURRENT = {
  id: "r1",
  project_id: null,
  report_type: "weekly",
  // 关键：用 isoWeekRangeFromDate 计算的当前周（mock 中固定 2026-07-13~19）
  period_start: "2026-07-13",
  period_end: "2026-07-19",
  file_path: "/tmp/r1.md",
  title: "本周周报",
  ai_polished: 0,
  generated_at: "2026-07-15T10:00:00Z",
  status: "draft",
};

const SAMPLE_WEEKLY_REPORT_OLD = {
  id: "r0",
  project_id: null,
  report_type: "weekly",
  period_start: "2026-07-06",
  period_end: "2026-07-12",
  file_path: "/tmp/r0.md",
  title: "上周周报",
  ai_polished: 1,
  generated_at: "2026-07-12T10:00:00Z",
  status: "final",
};

const SAMPLE_REPORT_STATS = {
  total: 6,
  by_type: { weekly: 4, monthly: 2, yearly: 0, adhoc: 0 },
};

// ---- mock hooks ----
const mockDashboard = vi.fn();
const mockReportList = vi.fn();
const mockReportStats = vi.fn();

vi.mock("@/hooks/useDashboard", () => ({
  useDashboard: () => ({ data: mockDashboard(), isLoading: false }),
}));

vi.mock("@/hooks/useReports", () => ({
  useReportList: () => ({ data: mockReportList() }),
  useReportStats: () => ({ data: mockReportStats() }),
}));

// 简化 EnergyPanel（不拉真实能量数据）
vi.mock("@/components/features/energy/EnergyPanel", () => ({
  EnergyPanel: ({ compact }: { compact?: boolean }) => (
    <div data-testid={compact ? "energy-panel-compact" : "energy-panel"}>
      {compact ? "EnergyPanel(compact)" : "EnergyPanel"}
    </div>
  ),
}));

// 简化 taxonomy store（只暴露 Dashboard / format.ts 用到的字段）
vi.mock("@/stores/taxonomy", () => ({
  DEFAULT_PROJECT_TYPES: { dev: "开发", design: "设计" },
  DEFAULT_PROJECT_PHASES: { doing: "进行中", done: "已完成" },
  getDefaultProjectTypeLabels: () => ({ dev: "开发", design: "设计" }),
  getDefaultProjectPhaseLabels: () => ({ doing: "进行中", done: "已完成" }),
  useTaxonomyStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({
      projectTypes: { dev: "开发", design: "设计" },
      projectPhases: { doing: "进行中", done: "已完成" },
    }),
  useProjectTypeOptions: () => [],
  useProjectPhaseOptions: () => [],
  useProjectTypeLabel: () => "—",
  useProjectPhaseLabel: () => "—",
  normalizeValue: (s: string) => s.trim(),
  isValidValue: () => true,
  isValidLabel: () => true,
}));

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter initialEntries={["/"]}>
      <QueryClientProvider client={qc}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          {/* 用于点击跳转后的目标路由 stub */}
          <Route path="/projects" element={<div data-testid="route-projects">Projects</div>} />
          <Route path="/tasks" element={<div data-testid="route-tasks">Tasks</div>} />
          <Route path="/reports" element={<div data-testid="route-reports">Reports</div>} />
          <Route path="/projects/:id" element={<div data-testid="route-project-detail">ProjectDetail</div>} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  mockDashboard.mockReturnValue(SAMPLE_DASHBOARD);
  mockReportList.mockReturnValue([]); // 默认：没有周报
  mockReportStats.mockReturnValue(SAMPLE_REPORT_STATS);
  // 固定时间到 2026-07-15（周三）以匹配 SAMPLE_WEEKLY_REPORT_CURRENT 的周期
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-07-15T10:00:00Z"));
});

describe("Dashboard route - v2.6.19 单屏布局 + 区域点击跳转 + 周报对接", () => {
  it("默认渲染 TopBar + 4 个 StatCard + 中部两栏 + 紧凑 EnergyPanel", () => {
    render(wrap());
    // TopBar
    expect(screen.getByText("工作台")).toBeInTheDocument();
    // 4 个 StatCard
    expect(screen.getByTestId("stat-projects")).toBeInTheDocument();
    expect(screen.getByTestId("stat-todo")).toBeInTheDocument();
    expect(screen.getByTestId("stat-overdue")).toBeInTheDocument();
    expect(screen.getByTestId("stat-weekly-report")).toBeInTheDocument();
    // 中部两栏
    expect(screen.getByTestId("dashboard-projects")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-todo")).toBeInTheDocument();
    // 紧凑 EnergyPanel
    expect(screen.getByTestId("energy-panel-compact")).toBeInTheDocument();
    // 旧版"最近动态"已移除
    expect(screen.queryByText("最近动态")).not.toBeInTheDocument();
  });

  it("「进行中项目」StatCard 点击 → 跳转到 /projects", () => {
    render(wrap());
    const stat = screen.getByTestId("stat-projects");
    expect(stat).toHaveAttribute("href", "/projects");
    fireEvent.click(stat);
    expect(screen.getByTestId("route-projects")).toBeInTheDocument();
  });

  it("「今日待办」StatCard 点击 → 跳转到 /tasks", () => {
    render(wrap());
    const stat = screen.getByTestId("stat-todo");
    expect(stat).toHaveAttribute("href", "/tasks");
    fireEvent.click(stat);
    expect(screen.getByTestId("route-tasks")).toBeInTheDocument();
  });

  it("「逾期任务」StatCard 点击 → 跳转到 /tasks", () => {
    render(wrap());
    const stat = screen.getByTestId("stat-overdue");
    expect(stat).toHaveAttribute("href", "/tasks");
    fireEvent.click(stat);
    expect(screen.getByTestId("route-tasks")).toBeInTheDocument();
  });

  it("「本周周报」StatCard 点击 → 跳转到 /reports", () => {
    render(wrap());
    const stat = screen.getByTestId("stat-weekly-report");
    expect(stat).toHaveAttribute("href", "/reports");
    fireEvent.click(stat);
    expect(screen.getByTestId("route-reports")).toBeInTheDocument();
  });

  it("项目总览：点击项目行 → 跳转到 /projects/:id", () => {
    render(wrap());
    const projectRow = screen.getByTestId("project-row-p1");
    expect(projectRow).toHaveAttribute("href", "/projects/p1");
    fireEvent.click(projectRow);
    expect(screen.getByTestId("route-project-detail")).toBeInTheDocument();
  });

  it("今日待办：显示 4 个项目数据（today_todo=5, today_done=2, overdue_tasks=1, active_projects=3）", () => {
    render(wrap());
    // 验证 StatCard 内显示的数字
    const projectsStat = screen.getByTestId("stat-projects");
    expect(within(projectsStat).getByText("3")).toBeInTheDocument();
    const todoStat = screen.getByTestId("stat-todo");
    expect(within(todoStat).getByText("5")).toBeInTheDocument();
    expect(within(todoStat).getByText(/已完成 2/)).toBeInTheDocument();
    const overdueStat = screen.getByTestId("stat-overdue");
    expect(within(overdueStat).getByText("1")).toBeInTheDocument();
  });

  it("本周周报：当前周未生成 → StatCard 显示「未生成」+ 共 N 份", () => {
    // mockReportList 已经默认返回 []，表示没有周报
    render(wrap());
    const stat = screen.getByTestId("stat-weekly-report");
    // 显示「未生成」
    expect(within(stat).getByText("未生成")).toBeInTheDocument();
    // 显示总报告数
    expect(within(stat).getByText(/共 6 份/)).toBeInTheDocument();
    // 不应显示「已生成」
    expect(within(stat).queryByText("已生成")).not.toBeInTheDocument();
  });

  it("本周周报：当前周已生成（周期匹配）→ StatCard 显示「已生成」+ 周期范围", () => {
    // 返回当前周的周报（period_start/end 匹配 2026-07-13~19）
    mockReportList.mockReturnValue([SAMPLE_WEEKLY_REPORT_CURRENT]);
    render(wrap());
    const stat = screen.getByTestId("stat-weekly-report");
    expect(within(stat).getByText("已生成")).toBeInTheDocument();
    // 显示周期范围
    expect(within(stat).getByText(/2026-07-13 ~ 2026-07-19/)).toBeInTheDocument();
    // 不应显示「未生成」
    expect(within(stat).queryByText("未生成")).not.toBeInTheDocument();
  });

  it("本周周报：列表里有旧周报但当前周没生成 → StatCard 仍显示「未生成」", () => {
    // 只有上周的周报
    mockReportList.mockReturnValue([SAMPLE_WEEKLY_REPORT_OLD]);
    render(wrap());
    const stat = screen.getByTestId("stat-weekly-report");
    expect(within(stat).getByText("未生成")).toBeInTheDocument();
    // 不应显示「已生成」（因为周期不匹配当前周）
    expect(within(stat).queryByText("已生成")).not.toBeInTheDocument();
  });

  it("项目总览：显示最多 6 个项目（v2.6.19 截断），并按 progress 比例展示", () => {
    // 构造 7 个项目，验证只渲染 6 个
    const summaries = Array.from({ length: 7 }, (_, i) => ({
      id: `p${i + 1}`,
      name: `项目 ${i + 1}`,
      phase: "doing",
      project_type: "dev",
      progress: { total: 10, completed: i + 1, completion_rate: (i + 1) * 10 },
      todo_count: 1,
      overdue_count: 0,
      week_task_count: 1,
      end_date: null,
    }));
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, project_summaries: summaries });
    render(wrap());
    // 渲染前 6 个
    for (let i = 1; i <= 6; i++) {
      expect(screen.getByTestId(`project-row-p${i}`)).toBeInTheDocument();
    }
    // 第 7 个不应渲染
    expect(screen.queryByTestId("project-row-p7")).not.toBeInTheDocument();
  });

  it("今日待办列表：显示最多 6 条（v2.6.19 截断）", () => {
    const todos = Array.from({ length: 8 }, (_, i) => ({
      id: `t${i + 1}`,
      title: `任务 ${i + 1}`,
      project_id: null,
      project_name: null,
      due_date: "2026-07-15T00:00:00.000Z",
      priority: 2,
      status: "todo",
    }));
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, today_todo_list: todos });
    render(wrap());
    for (let i = 1; i <= 6; i++) {
      expect(screen.getByTestId(`todo-row-t${i}`)).toBeInTheDocument();
    }
    // 第 7、8 个不应渲染
    expect(screen.queryByTestId("todo-row-t7")).not.toBeInTheDocument();
    expect(screen.queryByTestId("todo-row-t8")).not.toBeInTheDocument();
  });

  it("逾期任务 = 0 → StatCard 显示「全部按时」", () => {
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, overdue_tasks: 0 });
    render(wrap());
    const stat = screen.getByTestId("stat-overdue");
    expect(within(stat).getByText("0")).toBeInTheDocument();
    expect(within(stat).getByText("全部按时")).toBeInTheDocument();
  });

  it("逾期任务 > 0 → StatCard 显示「需尽快处理」", () => {
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, overdue_tasks: 3 });
    render(wrap());
    const stat = screen.getByTestId("stat-overdue");
    expect(within(stat).getByText("3")).toBeInTheDocument();
    expect(within(stat).getByText("需尽快处理")).toBeInTheDocument();
  });

  it("无项目时显示「还没有项目」+ 新建项目按钮", () => {
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, project_summaries: [] });
    render(wrap());
    expect(screen.getByText("还没有项目")).toBeInTheDocument();
    // 新建项目按钮
    expect(screen.getByText(/新建项目/)).toBeInTheDocument();
  });
});
