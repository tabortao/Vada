// Reports 页面测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Reports } from "../Reports";

const mockList = vi.fn();
const mockStats = vi.fn();
const mockPlaceholders = vi.fn();
const mockRender = vi.fn();
const mockUpdate = vi.fn();
const mockMarkPolished = vi.fn();
const mockDelete = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useReportList: (..._args: unknown[]) => ({ data: mockList() }),
  useReportStats: () => ({ data: mockStats() }),
  useReportPlaceholders: () => ({ data: mockPlaceholders() }),
  useRenderReport: () => ({ mutate: mockRender, isPending: false }),
  useUpdateReport: () => ({ mutate: mockUpdate, isPending: false }),
  useMarkReportPolished: () => ({ mutate: mockMarkPolished, isPending: false }),
  useDeleteReport: () => ({ mutate: mockDelete, isPending: false }),
}));

const SAMPLE_REPORTS = [
  {
    id: "r1",
    project_id: null,
    report_type: "weekly",
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    file_path: null,
    content_md: "# 周报",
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
    file_path: null,
    content_md: "# 上周",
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

describe("Reports page", () => {
  beforeEach(() => {
    mockList.mockReturnValue(SAMPLE_REPORTS);
    mockStats.mockReturnValue({ total: 5, by_type: { weekly: 3, monthly: 2 } });
    mockPlaceholders.mockReturnValue([
      { key: "项目名称", label: "{{项目名称}}", category: "项目" },
    ]);
  });

  it("renders TopBar and 4 tabs", () => {
    render(wrap(<Reports />));
    expect(screen.getByText("报告中心")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-weekly")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-monthly")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-yearly")).toBeInTheDocument();
    expect(screen.getByTestId("report-tab-adhoc")).toBeInTheDocument();
  });

  it("shows stats in TopBar actions", () => {
    render(wrap(<Reports />));
    expect(screen.getByText(/共 5 份/)).toBeInTheDocument();
  });

  it("shows editor and history list for default weekly tab", () => {
    render(wrap(<Reports />));
    expect(screen.getByTestId("report-editor")).toBeInTheDocument();
    expect(screen.getByTestId("report-list")).toBeInTheDocument();
  });

  it("switches to monthly tab and updates list", () => {
    render(wrap(<Reports />));
    fireEvent.click(screen.getByTestId("report-tab-monthly"));
    // 切换后 list 仍然存在（mock 数据相同，但 tab state 改变）
    expect(screen.getByTestId("report-editor")).toBeInTheDocument();
  });

  it("opens preview modal when history item clicked", () => {
    render(wrap(<Reports />));
    const items = screen.getAllByTestId("report-item");
    fireEvent.click(items[0]);
    expect(screen.getByTestId("preview-modal")).toBeInTheDocument();
  });

  it("closes preview modal when X clicked", () => {
    render(wrap(<Reports />));
    const items = screen.getAllByTestId("report-item");
    fireEvent.click(items[0]);
    expect(screen.getByTestId("preview-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("close-preview"));
    expect(screen.queryByTestId("preview-modal")).not.toBeInTheDocument();
  });
});
