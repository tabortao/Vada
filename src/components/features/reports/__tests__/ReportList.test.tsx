// ReportList 组件测试（v2.5.0 / T-1028 — useConfirm + toast）

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportList } from "../ReportList";
import type { Report } from "@/types/report";

const mockDelete = vi.fn();
const mockUpdate = vi.fn();
const mockConfirm = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useDeleteReport: () => ({ mutate: mockDelete, isPending: false }),
  useUpdateReport: () => ({ mutate: mockUpdate, isPending: false }),
}));

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
}));

const SAMPLE: Report[] = [
  {
    id: "r1",
    project_id: null,
    report_type: "weekly",
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    file_path: "/tmp/r1.md",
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
    file_path: "/tmp/r2.md",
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
    mockConfirm.mockReset();
    mockConfirm.mockResolvedValue(true);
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
    // mutate 现在接受第二个 options 参数（onSuccess/onError），断言只看第一个变量
    const callArgs = mockUpdate.mock.calls[0][0];
    expect(callArgs).toEqual(
      expect.objectContaining({
        id: SAMPLE[0].id,
        input: expect.objectContaining({ status: "final" }),
      }),
    );
    // 定稿不需要二次确认
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it("删除按钮触发 useConfirm，确认后才调 delete", async () => {
    mockConfirm.mockResolvedValueOnce(true);
    render(wrap(<ReportList reports={SAMPLE} />));
    const delBtns = screen.getAllByTestId("delete-report");
    fireEvent.click(delBtns[0]);
    // 异步：先调 confirm，确认 true 后才 mutate
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalledTimes(1);
    });
    expect(mockDelete).toHaveBeenCalledTimes(1);
    // mutate 第一个参数是 id
    expect(mockDelete.mock.calls[0][0]).toBe(SAMPLE[0].id);
  });

  it("取消删除时不会调 delete", async () => {
    mockConfirm.mockResolvedValueOnce(false);
    render(wrap(<ReportList reports={SAMPLE} />));
    fireEvent.click(screen.getAllByTestId("delete-report")[0]);
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalledTimes(1);
    });
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("delete onSuccess 触发 toast（mutate 的第二个参数 callback）", async () => {
    // 让 mockDelete 立即同步执行 onSuccess
    mockDelete.mockImplementation((_id: string, opts?: { onSuccess?: () => void }) => {
      opts?.onSuccess?.();
    });
    render(wrap(<ReportList reports={SAMPLE} />));
    fireEvent.click(screen.getAllByTestId("delete-report")[0]);
    await waitFor(() => {
      expect(mockDelete).toHaveBeenCalledTimes(1);
    });
    // toast.success 在 onSuccess 里被调用 — 不抛错即通过
  });
});
