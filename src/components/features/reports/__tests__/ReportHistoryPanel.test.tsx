// ReportHistoryPanel 组件测试（T-1036 / v2.5.3）
//
// 验证：
// 1. 接收 reportType prop 时强制按 report_type 过滤（周报 Tab 只显示周报）
// 2. 不传 reportType 时维持原有行为（向后兼容）
// 3. 报告列表只显示 reportType 匹配的报告

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportHistoryPanel } from "../ReportHistoryPanel";
import type { ProjectScope, Report } from "@/types/report";

const mockList = vi.fn();
const mockProjects = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useReportList: (filter: Record<string, unknown>) => ({
    data: mockList(filter) as Report[] | undefined,
    isLoading: false,
  }),
}));

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: mockProjects() }),
}));

const SCOPE_ALL: ProjectScope = { kind: "all" };

const SAMPLE_REPORTS: Report[] = [
  {
    id: "w1",
    project_id: null,
    report_type: "weekly",
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    file_path: "D:/VadaData/reports/w1.md",
    file_size: 256,
    title: "周报 1",
    ai_polished: 0,
    generated_at: "2026-07-12T10:00:00Z",
    updated_at: null,
    status: "draft",
  },
  {
    id: "m1",
    project_id: null,
    report_type: "monthly",
    period_start: "2026-07-01",
    period_end: "2026-07-31",
    file_path: "D:/VadaData/reports/m1.md",
    file_size: 512,
    title: "月报 1",
    ai_polished: 0,
    generated_at: "2026-07-31T18:00:00Z",
    updated_at: null,
    status: "draft",
  },
  {
    id: "y1",
    project_id: null,
    report_type: "yearly",
    period_start: "2026-01-01",
    period_end: "2026-12-31",
    file_path: "D:/VadaData/reports/y1.md",
    file_size: 1024,
    title: "年报 1",
    ai_polished: 0,
    generated_at: "2026-12-31T18:00:00Z",
    updated_at: null,
    status: "final",
  },
];

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe("ReportHistoryPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProjects.mockReturnValue([]);
  });

  it("不传 reportType 时维持原有行为（filter 不含 report_type）", () => {
    mockList.mockReturnValue(SAMPLE_REPORTS);
    render(
      <ReportHistoryPanel
        scope={SCOPE_ALL}
        onSelect={() => {}}
        selectedId={null}
      />,
      { wrapper: makeWrapper() },
    );
    // 第一次 useReportList 调用
    const filter = mockList.mock.calls[0][0];
    expect(filter).not.toHaveProperty("report_type");
  });

  it("传 reportType='weekly' 时 filter 强制 report_type=weekly", async () => {
    // 后端只返回周报（模拟后端已按 report_type 过滤）
    mockList.mockReturnValue([SAMPLE_REPORTS[0]]);
    const { container } = render(
      <ReportHistoryPanel
        scope={SCOPE_ALL}
        onSelect={() => {}}
        selectedId={null}
        reportType="weekly"
      />,
      { wrapper: makeWrapper() },
    );
    await waitFor(() => {
      const filter = mockList.mock.calls[0][0];
      expect(filter.report_type).toBe("weekly");
    });
    // 类型过滤下拉应该被隐藏（外层 Tab 已控制）
    expect(
      container.querySelector('[data-testid="history-type-filter"]'),
    ).not.toBeInTheDocument();
  });

  it("传 reportType='monthly' 时 filter 强制 report_type=monthly", async () => {
    mockList.mockReturnValue([SAMPLE_REPORTS[1]]);
    render(
      <ReportHistoryPanel
        scope={SCOPE_ALL}
        onSelect={() => {}}
        selectedId={null}
        reportType="monthly"
      />,
      { wrapper: makeWrapper() },
    );
    await waitFor(() => {
      const filter = mockList.mock.calls[0][0];
      expect(filter.report_type).toBe("monthly");
    });
  });

  it("传 reportType='yearly' 时 filter 强制 report_type=yearly", async () => {
    mockList.mockReturnValue([SAMPLE_REPORTS[2]]);
    render(
      <ReportHistoryPanel
        scope={SCOPE_ALL}
        onSelect={() => {}}
        selectedId={null}
        reportType="yearly"
      />,
      { wrapper: makeWrapper() },
    );
    await waitFor(() => {
      const filter = mockList.mock.calls[0][0];
      expect(filter.report_type).toBe("yearly");
    });
  });

  it("传 reportType='adhoc' 时 filter 强制 report_type=adhoc", async () => {
    mockList.mockReturnValue([]);
    render(
      <ReportHistoryPanel
        scope={SCOPE_ALL}
        onSelect={() => {}}
        selectedId={null}
        reportType="adhoc"
      />,
      { wrapper: makeWrapper() },
    );
    await waitFor(() => {
      const filter = mockList.mock.calls[0][0];
      expect(filter.report_type).toBe("adhoc");
    });
  });

  it("列表第二行展示更新时间与元信息，不再重复日期区间（v2.41.0）", () => {
    mockList.mockReturnValue([SAMPLE_REPORTS[0]]);
    render(
      <ReportHistoryPanel
        scope={SCOPE_ALL}
        onSelect={() => {}}
        selectedId={null}
        reportType="weekly"
      />,
      { wrapper: makeWrapper() },
    );
    const item = screen.getByTestId("history-item-w1");
    expect(item.textContent).toContain("更新");
    expect(item.textContent).not.toContain("2026-07-06 ~ 2026-07-12");
  });
});
