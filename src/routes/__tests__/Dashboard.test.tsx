/**
 * Dashboard 路由集成测试（v2.37.0 工作台 UI 美化重构后）
 *
 * 覆盖：
 * - 顶部栏：问候 · 工作台 + 日期周次 + 搜索触发器 + 新建任务按钮
 * - 4 个紧凑 KPI 卡全部可点击跳转，周报状态显示
 * - 非对称双栏：今日待办（7/12）+ 项目总览 / 补水站（5/12）
 * - 今日待办：分组（已逾期 / 今日计划）、快捷录入、悬浮操作、已完成折叠
 * - 项目总览：去外框、智能排序（逾期优先）、最多 5 条
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Dashboard } from "../Dashboard";
import { useUIStore } from "@/stores/ui";

// ---- mock 数据 ----
const SAMPLE_DASHBOARD = {
  active_projects: 3,
  today_todo: 5,
  today_done: 2,
  overdue_tasks: 1,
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
      due_date: "2099-07-15T00:00:00.000Z",
      priority: 1,
      status: "doing",
    },
    {
      id: "t2",
      title: "代码审查",
      project_id: "p2",
      project_name: "网站重构",
      due_date: "2020-07-14T00:00:00.000Z",
      priority: 2,
      status: "todo",
    },
  ],
};

const SAMPLE_WEEKLY_REPORT_CURRENT = {
  id: "r1",
  project_id: null,
  report_type: "weekly",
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
const mockCreateTask = vi.fn();
const mockCompleteTask = vi.fn();

vi.mock("@/hooks/useDashboard", () => ({
  useDashboard: () => ({ data: mockDashboard(), isLoading: false }),
}));

vi.mock("@/hooks/useReports", () => ({
  useReportList: () => ({ data: mockReportList() }),
  useReportStats: () => ({ data: mockReportStats() }),
}));

vi.mock("@/hooks/useTasks", () => ({
  useCreateTask: () => ({ mutateAsync: mockCreateTask, isPending: false }),
  useCompleteTask: () => ({ mutate: mockCompleteTask, isPending: false }),
}));

// 简化 WaterStationCard（不拉真实补水数据）
vi.mock("@/components/features/water-reminder/WaterStationCard", () => ({
  WaterStationCard: () => (
    <div data-testid="water-station-card">WaterStationCard</div>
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
  mockReportList.mockReturnValue([]);
  mockReportStats.mockReturnValue(SAMPLE_REPORT_STATS);
  mockCreateTask.mockReset();
  mockCreateTask.mockResolvedValue({ id: "new-task" });
  mockCompleteTask.mockReset();
  useUIStore.setState({ globalSearchOpen: false });
  // 固定时间到 2026-07-15（周三）以匹配 SAMPLE_WEEKLY_REPORT_CURRENT 的周期
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-07-15T10:00:00Z"));
});

describe("Dashboard route - v2.37.0 工作台 UI 美化", () => {
  it("默认渲染：顶部栏 + 4 个 KPI + 非对称双栏 + 补水站", () => {
    render(wrap());
    expect(screen.getByText(/工作台/)).toBeInTheDocument();
    expect(screen.getByTestId("stat-projects")).toBeInTheDocument();
    expect(screen.getByTestId("stat-todo")).toBeInTheDocument();
    expect(screen.getByTestId("stat-overdue")).toBeInTheDocument();
    expect(screen.getByTestId("stat-weekly-report")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-projects")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-todo")).toBeInTheDocument();
    expect(screen.getByTestId("water-station-card")).toBeInTheDocument();
    expect(screen.queryByText("最近动态")).not.toBeInTheDocument();
  });

  it("顶部栏：搜索触发器唤起全局搜索 + 新建任务按钮跳转 /tasks", () => {
    render(wrap());
    fireEvent.click(screen.getByTestId("dashboard-search-trigger"));
    expect(useUIStore.getState().globalSearchOpen).toBe(true);
    const newTask = screen.getByTestId("dashboard-new-task");
    expect(newTask).toHaveAttribute("href", "/tasks");
  });

  it("KPI「进行中项目」点击 → /projects", () => {
    render(wrap());
    const stat = screen.getByTestId("stat-projects");
    expect(stat).toHaveAttribute("href", "/projects");
    fireEvent.click(stat);
    expect(screen.getByTestId("route-projects")).toBeInTheDocument();
  });

  it("KPI「今日待办」点击 → /tasks 且展示迷你环形进度", () => {
    render(wrap());
    const stat = screen.getByTestId("stat-todo");
    expect(stat).toHaveAttribute("href", "/tasks");
    expect(within(stat).getByTestId("stat-todo-ring")).toBeInTheDocument();
    fireEvent.click(stat);
    expect(screen.getByTestId("route-tasks")).toBeInTheDocument();
  });

  it("KPI「逾期任务」>0 时高亮 + 处理提示，点击 → /tasks", () => {
    render(wrap());
    const stat = screen.getByTestId("stat-overdue");
    expect(stat).toHaveAttribute("href", "/tasks");
    expect(within(stat).getByText("处理 →")).toBeInTheDocument();
    fireEvent.click(stat);
    expect(screen.getByTestId("route-tasks")).toBeInTheDocument();
  });

  it("KPI「本周周报」未生成：显示未生成 + 共 N 份 + 去生成，点击 → /reports", () => {
    render(wrap());
    const stat = screen.getByTestId("stat-weekly-report");
    expect(within(stat).getByText("未生成")).toBeInTheDocument();
    expect(within(stat).getByText(/共 6 份/)).toBeInTheDocument();
    expect(within(stat).getByText("去生成")).toBeInTheDocument();
    fireEvent.click(stat);
    expect(screen.getByTestId("route-reports")).toBeInTheDocument();
  });

  it("KPI「本周周报」已生成（周期匹配）：显示已生成 + 周期范围 + 查看", () => {
    mockReportList.mockReturnValue([SAMPLE_WEEKLY_REPORT_CURRENT]);
    render(wrap());
    const stat = screen.getByTestId("stat-weekly-report");
    expect(within(stat).getByText("已生成")).toBeInTheDocument();
    expect(within(stat).getByText(/2026-07-13 ~ 2026-07-19/)).toBeInTheDocument();
    expect(within(stat).getByText("查看")).toBeInTheDocument();
    expect(within(stat).queryByText("未生成")).not.toBeInTheDocument();
  });

  it("KPI：旧周报不匹配当前周 → 仍显示未生成", () => {
    mockReportList.mockReturnValue([SAMPLE_WEEKLY_REPORT_OLD]);
    render(wrap());
    const stat = screen.getByTestId("stat-weekly-report");
    expect(within(stat).getByText("未生成")).toBeInTheDocument();
    expect(within(stat).queryByText("已生成")).not.toBeInTheDocument();
  });

  it("KPI 数字：进行中 3 / 今日待办 5 已完成 2 / 逾期 1", () => {
    render(wrap());
    expect(within(screen.getByTestId("stat-projects")).getByText("3")).toBeInTheDocument();
    const todoStat = screen.getByTestId("stat-todo");
    expect(within(todoStat).getByText("5")).toBeInTheDocument();
    expect(within(todoStat).getByText(/已完成 2/)).toBeInTheDocument();
    expect(within(screen.getByTestId("stat-overdue")).getByText("1")).toBeInTheDocument();
  });

  it("逾期任务 = 0 → 显示「全部按时」", () => {
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, overdue_tasks: 0 });
    render(wrap());
    const stat = screen.getByTestId("stat-overdue");
    expect(within(stat).getByText("0")).toBeInTheDocument();
    expect(within(stat).getByText("全部按时")).toBeInTheDocument();
  });

  it("项目总览：点击项目行 → /projects/:id", () => {
    render(wrap());
    const projectRow = screen.getByTestId("project-row-p1");
    expect(projectRow).toHaveAttribute("href", "/projects/p1");
    fireEvent.click(projectRow);
    expect(screen.getByTestId("route-project-detail")).toBeInTheDocument();
  });

  it("项目总览：智能排序（有逾期项目置顶）+ 最多展示 5 条", () => {
    const summaries = Array.from({ length: 7 }, (_, i) => ({
      id: `p${i + 1}`,
      name: `项目 ${i + 1}`,
      phase: "doing",
      project_type: "dev",
      progress: { total: 10, completed: 10, completion_rate: 100 },
      todo_count: 0,
      overdue_count: 0,
      week_task_count: 0,
      end_date: null,
    }));
    // 第 7 个有逾期，应置顶展示；100% 已完成的靠后
    summaries[6] = { ...summaries[6], overdue_count: 2 };
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, project_summaries: summaries });
    render(wrap());
    // 最多 5 条
    const rows = screen.getAllByTestId(/^project-row-/);
    expect(rows.length).toBe(5);
    // 有逾期的项目排第一
    expect(rows[0]).toHaveAttribute("data-testid", "project-row-p7");
    // 100% 完成项目不会挤掉有逾期的项目
    expect(screen.getByTestId("project-row-p7")).toBeInTheDocument();
  });

  it("无项目时显示「还没有项目」+ 新建项目按钮", () => {
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, project_summaries: [] });
    render(wrap());
    expect(screen.getByText("还没有项目")).toBeInTheDocument();
    expect(screen.getByText(/新建项目/)).toBeInTheDocument();
  });

  it("今日待办：按逾期 / 今日计划分组，逾期组置顶", () => {
    render(wrap());
    const overdueGroup = screen.getByTestId("todo-group-overdue");
    const plannedGroup = screen.getByTestId("todo-group-planned");
    expect(within(overdueGroup).getByTestId("todo-row-t2")).toBeInTheDocument();
    expect(within(plannedGroup).getByTestId("todo-row-t1")).toBeInTheDocument();
    // 逾期任务带红色日期胶囊样式类
    expect(within(overdueGroup).getByText("已逾期")).toBeInTheDocument();
    expect(within(plannedGroup).getByText("今日计划")).toBeInTheDocument();
  });

  it("今日待办：点击复选框直接标记完成", () => {
    render(wrap());
    fireEvent.click(screen.getByTestId("todo-checkbox-t1"));
    expect(mockCompleteTask).toHaveBeenCalledWith({ id: "t1", complete: true });
  });

  it("今日待办：行内悬浮微操作包含打开任务 / 打开项目链接", () => {
    render(wrap());
    const row = screen.getByTestId("todo-row-t1");
    expect(within(row).getByLabelText("打开任务")).toHaveAttribute(
      "href",
      "/tasks?task=t1",
    );
    expect(within(row).getByLabelText("打开项目")).toHaveAttribute(
      "href",
      "/projects/p1",
    );
  });

  it("今日待办：快捷录入框 Enter 创建今日待办", async () => {
    render(wrap());
    const input = screen.getByTestId("dashboard-quick-add");
    fireEvent.change(input, { target: { value: "写周报" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreateTask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "写周报",
          priority: 2,
          inbox: true,
          due_date: expect.any(String),
        }),
      );
    });
  });

  it("今日待办：快捷录入空内容不创建", () => {
    render(wrap());
    const input = screen.getByTestId("dashboard-quick-add");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mockCreateTask).not.toHaveBeenCalled();
  });

  it("今日待办：今日已完成 N 项时展示折叠区", () => {
    render(wrap());
    const toggle = screen.getByTestId("todo-done-toggle");
    expect(toggle).toHaveTextContent("已完成 (2)");
    expect(screen.queryByTestId("todo-done-body")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByTestId("todo-done-body")).toBeInTheDocument();
  });

  it("今日待办：无待办时显示空态", () => {
    mockDashboard.mockReturnValue({ ...SAMPLE_DASHBOARD, today_todo_list: [] });
    render(wrap());
    expect(screen.getByText("今日无待办")).toBeInTheDocument();
  });
});
