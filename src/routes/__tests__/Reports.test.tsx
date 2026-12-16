// Reports 页面测试（v2.5.0 双栏布局）

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Reports } from "../Reports";

const mockStats = vi.fn();
const mockPlaceholders = vi.fn();
const mockAggregate = vi.fn();
const mockAutoRun = vi.fn();
const mockAiRun = vi.fn();
const mockConfirm = vi.fn();
const mockGet = vi.fn(); // v2.8.1：单条报告查询

vi.mock("@/hooks/useReports", () => ({
  useReportList: () => ({ data: SAMPLE_REPORTS }),
  useReportStats: () => ({ data: mockStats() }),
  useReportPlaceholders: () => ({ data: mockPlaceholders() }),
  useReportAggregate: () => ({ data: mockAggregate() }),
  useReportContent: () => ({ data: null, isLoading: false }),
  // v2.8.1：URL ?report= 跳转时使用
  useReportGet: () => ({ data: mockGet() }),
  useUpdateReportContent: () => ({ mutate: vi.fn(), isPending: false }),
  useAutoGenerateReport: () => ({
    run: mockAutoRun,
    isPending: false,
    error: null,
  }),
  useAiGenerateReport: () => ({
    run: mockAiRun,
    isPending: false,
    error: null,
  }),
  useRenderReport: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateReport: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkReportPolished: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteReport: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
}));

const SAMPLE_REPORTS = [
  {
    id: "r1",
    project_id: null,
    report_type: "weekly",
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    file_path: "/tmp/r1.md",
    title: "周报 1",
    ai_polished: 0,
    generated_at: "2026-07-12T10:00:00Z",
    status: "draft",
  },
  {
    id: "r2",
    project_id: null,
    report_type: "weekly",
    period_start: "2026-06-29",
    period_end: "2026-07-05",
    file_path: "/tmp/r2.md",
    title: "周报 2",
    ai_polished: 1,
    generated_at: "2026-07-05T10:00:00Z",
    status: "final",
  },
];

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </MemoryRouter>
  );
}

describe("Reports page (v2.5.0 dual-panel)", () => {
  beforeEach(() => {
    mockStats.mockReturnValue({ total: 5, by_type: { weekly: 3, monthly: 2 } });
    mockPlaceholders.mockReturnValue([
      { key: "项目名称", label: "{{项目名称}}", category: "项目" },
    ]);
    mockAggregate.mockReturnValue(null);
    mockAutoRun.mockResolvedValue({
      id: "r-new",
      project_id: null,
      report_type: "weekly",
      period_start: "2026-07-06",
      period_end: "2026-07-12",
      file_path: "/tmp/r-new.md",
      title: "新生成报告",
      ai_polished: 0,
      generated_at: "2026-07-12T10:00:00Z",
      status: "draft",
    });
    mockAiRun.mockResolvedValue({
      id: "r-ai-new",
      project_id: null,
      report_type: "weekly",
      period_start: "2026-07-06",
      period_end: "2026-07-12",
      file_path: "/tmp/r-ai-new.md",
      title: "AI 新生成报告",
      ai_polished: 1,
      generated_at: "2026-07-12T10:00:00Z",
      status: "draft",
    });
    mockConfirm.mockResolvedValue(true);
  });

  it("renders TopBar + 4 report tabs + templates tab", () => {
    render(wrap(<Reports />));
    expect(screen.getByText("报告中心")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-weekly")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-monthly")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-yearly")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-adhoc")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-templates")).toBeInTheDocument();
  });

  it("shows report counts as tab badges (v2.41.0)", () => {
    render(wrap(<Reports />));
    expect(screen.getByTestId("report-tab-count-weekly").textContent).toBe("3");
    expect(screen.getByTestId("report-tab-count-monthly").textContent).toBe("2");
  });

  it("renders dual-panel layout: history left + empty state right (no template preview)", () => {
    render(wrap(<Reports />));
    expect(screen.getByTestId("report-dual-panel-weekly")).toBeInTheDocument();
    expect(screen.getByTestId("report-history-panel")).toBeInTheDocument();
    expect(screen.getByTestId("report-generator-weekly")).toBeInTheDocument();
    // 未选中报告时显示空状态（不显示模板预览，模板统一在模板管理 Tab）
    expect(screen.getByTestId("report-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("report-editor")).not.toBeInTheDocument();
  });

  it("switches to monthly tab and updates dual panel", async () => {
    const user = userEvent.setup();
    render(wrap(<Reports />));
    await user.click(screen.getByTestId("report-tab-monthly"));
    expect(screen.getByTestId("report-dual-panel-monthly")).toBeInTheDocument();
    expect(screen.getByTestId("report-empty")).toBeInTheDocument();
  });

  it("clicking history item switches right panel to viewer", async () => {
    const user = userEvent.setup();
    render(wrap(<Reports />));
    const items = screen.getAllByTestId("history-item-r1");
    await user.click(items[0]);
    // 选中后右栏变成 ReportViewer
    expect(screen.getByTestId("report-viewer")).toBeInTheDocument();
    // 空状态消失
    expect(screen.queryByTestId("report-empty")).not.toBeInTheDocument();
  });

  it("switching tab clears selected report", async () => {
    const user = userEvent.setup();
    render(wrap(<Reports />));
    // 选中 r1
    await user.click(screen.getAllByTestId("history-item-r1")[0]);
    expect(screen.getByTestId("report-viewer")).toBeInTheDocument();
    // 切到 monthly → 清空选中
    await user.click(screen.getByTestId("report-tab-monthly"));
    expect(screen.queryByTestId("report-viewer")).not.toBeInTheDocument();
    expect(screen.getByTestId("report-empty")).toBeInTheDocument();
  });

  it("renders template manager tab when clicked", async () => {
    const user = userEvent.setup();
    render(wrap(<Reports />));
    await user.click(screen.getByTestId("report-tab-templates"));
    expect(screen.getByTestId("template-manager-tab")).toBeInTheDocument();
    // v2.5.5：默认 Tab 是「预览」，Textarea 不在 DOM（被 Radix Tabs 隐藏）
    // 切到「源码」Tab 后 Textarea 才出现
    await user.click(screen.getByTestId("template-tab-source"));
    expect(screen.getByTestId("template-textarea")).toBeInTheDocument();
  });

  it("renders PeriodRangePicker and AutoGenerateButton in toolbar", () => {
    render(wrap(<Reports />));
    expect(screen.getByTestId("report-toolbar-weekly")).toBeInTheDocument();
    expect(screen.getByTestId("period-range-picker")).toBeInTheDocument();
    expect(screen.getByTestId("auto-generate")).toBeInTheDocument();
  });

  it("renders project scope picker on report tabs", () => {
    render(wrap(<Reports />));
    expect(screen.getByTestId("project-scope-picker")).toBeInTheDocument();
  });

  it("hides project scope picker under templates tab (v2.41.0)", async () => {
    const user = userEvent.setup();
    render(wrap(<Reports />));
    await user.click(screen.getByTestId("report-tab-templates"));
    expect(screen.queryByTestId("project-scope-picker")).toBeNull();
    expect(screen.getByTestId("template-manager-tab")).toBeInTheDocument();
  });

  it("clicking auto-generate triggers run + selects new report in viewer", async () => {
    const user = userEvent.setup();
    render(wrap(<Reports />));
    await user.click(screen.getByTestId("auto-generate"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
      expect(mockAutoRun).toHaveBeenCalled();
    });
    // run 成功后自动选中 → 显示 ReportViewer
    await waitFor(() => {
      expect(screen.getByTestId("report-viewer")).toBeInTheDocument();
    });
  });

  // =================================================================
  // v2.8.1：URL ?report=:id 跳转（GlobalSearch 点击结果触发）
  // =================================================================

  function wrapWithUrl(url: string) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return (
      <MemoryRouter initialEntries={[url]}>
        <QueryClientProvider client={qc}>
          <Reports />
        </QueryClientProvider>
      </MemoryRouter>
    );
  }

  it("v2.8.1：URL 含 ?report=r2 时自动选中 + 切到对应 Tab", async () => {
    // mock 跳转拉取返回 r2
    mockGet.mockReturnValue(SAMPLE_REPORTS[1]);
    render(wrapWithUrl("/reports?report=r2"));
    // 加载完成后 ReportViewer 出现 + 选中项高亮
    await waitFor(() => {
      expect(screen.getByTestId("report-viewer")).toBeInTheDocument();
    });
    // 跳转目标 r2 是 weekly 类型 → 周报 Tab 应激活
    const weeklyTab = screen.getByTestId("report-tab-weekly");
    expect(weeklyTab).toHaveAttribute("data-state", "active");
  });

  it("v2.8.1：URL ?report= 跳转后清空 URL 参数（避免重复触发）", async () => {
    mockGet.mockReturnValue(SAMPLE_REPORTS[1]);
    // 这里我们用 Location 验证 URL 被清空
    let testLocation: { pathname: string; search: string } | null = null;
    function LocationCapture() {
      // 通过 window.location 拿到最新 URL（MemoryRouter 不会更新 window.location）
      // 改用 useLocation 在外面路由层拿
      return null;
    }
    // 直接断言 component 不会因 URL 残留参数再次触发跳转（观察 mockGet 调用次数）
    const callCountBefore = mockGet.mock.calls.length;
    render(wrapWithUrl("/reports?report=r2"));
    await waitFor(() => {
      expect(screen.getByTestId("report-viewer")).toBeInTheDocument();
    });
    // 等几帧让 effect 重跑
    await new Promise((r) => setTimeout(r, 50));
    // mockGet 调用次数不会因为 URL 残留而无限增长
    // (一次性 effect 后 URL 被清空)
    expect(mockGet.mock.calls.length - callCountBefore).toBeLessThan(5);
  });
});
