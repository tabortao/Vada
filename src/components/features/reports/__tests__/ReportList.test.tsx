// ReportList 组件测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportList } from "../ReportList";
import type { Report } from "@/types/report";

const mockDelete = vi.fn();
const mockUpdate = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useDeleteReport: () => ({ mutate: mockDelete, isPending: false }),
  useUpdateReport: () => ({ mutate: mockUpdate, isPending: false }),
}));

const SAMPLE: Report[] = [
  {
    id: "r1",
    project_id: null,
    report_type: "weekly",
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    file_path: null,
    content_md: "# 1",
    ai_polished: 1,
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
    content_md: "# 2",
    ai_polished: 0,
    generated_at: "2026-07-05T10:00:00Z",
    status: "final",
  },
];

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("ReportList", () => {
  beforeEach(() => {
    mockDelete.mockClear();
    mockUpdate.mockClear();
    // confirm 默认 true
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("renders empty state when no reports", () => {
    render(wrap(<ReportList reports={[]} />));
    expect(screen.getByTestId("report-list-empty")).toBeInTheDocument();
    expect(screen.getByText("尚无报告")).toBeInTheDocument();
  });

  it("renders report items with type and status badges", () => {
    render(wrap(<ReportList reports={SAMPLE} />));
    const items = screen.getAllByTestId("report-item");
    expect(items).toHaveLength(2);
    expect(screen.getAllByText("周报")).toHaveLength(2);
    // 状态徽章
    expect(screen.getByText("草稿")).toBeInTheDocument();
    expect(screen.getByText("已定稿")).toBeInTheDocument();
  });

  it("shows AI polished sparkles icon when ai_polished=1", () => {
    render(wrap(<ReportList reports={SAMPLE} />));
    // 第一条记录有 ai_polished=1
    const sparkles = screen.getAllByLabelText("AI 已润色");
    expect(sparkles.length).toBeGreaterThanOrEqual(1);
  });

  it("calls onSelect when item clicked", () => {
    const onSelect = vi.fn();
    render(wrap(<ReportList reports={SAMPLE} onSelect={onSelect} />));
    fireEvent.click(screen.getAllByTestId("report-item")[0]);
    expect(onSelect).toHaveBeenCalledWith(SAMPLE[0]);
  });

  it("calls mark final on draft report button click", () => {
    render(wrap(<ReportList reports={SAMPLE} />));
    const markFinalBtns = screen.getAllByTestId("mark-final");
    expect(markFinalBtns.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(markFinalBtns[0]);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ status: "final" }),
      }),
    );
  });

  it("calls delete with confirmation", () => {
    render(wrap(<ReportList reports={SAMPLE} />));
    const delBtns = screen.getAllByTestId("delete-report");
    fireEvent.click(delBtns[0]);
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });
});
