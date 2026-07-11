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

vi.mock("@/hooks/useReports", () => ({
  useReportList: () => ({ data: SAMPLE_REPORTS }),
  useReportStats: () => ({ data: mockStats() }),
  useReportPlaceholders: () => ({ data: mockPlaceholders() }),
  useReportAggregate: () => ({ data: mockAggregate() }),
  useReportContent: () => ({ data: null, isLoading: false }),
  useUpdateReportContent: () => ({ mutate: vi.fn(), isPending: false }),
  useReportVersions: () => ({ data: [], isLoading: false }),
  useRestoreReportVersion: () => ({ mutate: vi.fn(), isPending: false }),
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

  it("shows stats in TopBar actions", () => {
    render(wrap(<Reports />));
    expect(screen.getByText(/共 5 份/)).toBeInTheDocument();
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

  it("renders project scope picker", () => {
    render(wrap(<Reports />));
    expect(screen.getByTestId("project-scope-picker")).toBeInTheDocument();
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
});
