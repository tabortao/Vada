// ReportViewer 组件测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportViewer } from "../ReportViewer";
import type { Report, ReportContent } from "@/types/report";

const mockUseReportContent = vi.fn();
const mockUpdateContent = vi.fn();
const mockUpdateReport = vi.fn();
const mockDelete = vi.fn();
const mockUseReportVersions = vi.fn();
const mockUseRestore = vi.fn();
const mockConfirm = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useReportContent: (id: string | undefined) => mockUseReportContent(id),
  useUpdateReportContent: () => ({ mutate: mockUpdateContent, isPending: false }),
  useUpdateReport: () => ({ mutate: mockUpdateReport, isPending: false }),
  useDeleteReport: () => ({ mutate: mockDelete, isPending: false }),
  useReportVersions: (id: string | undefined) => mockUseReportVersions(id),
  useRestoreReportVersion: () => ({ mutate: mockUseRestore, isPending: false }),
}));

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
}));

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: [] }),
}));

// 模拟 navigator.clipboard
Object.assign(navigator, {
  clipboard: {
    writeText: vi.fn().mockResolvedValue(undefined),
  },
});

const SAMPLE_REPORT: Report = {
  id: "r1",
  project_id: null,
  report_type: "weekly",
  period_start: "2026-07-06",
  period_end: "2026-07-12",
  file_path: "/tmp/r1.md",
  file_size: 100,
  title: "周报标题",
  ai_polished: 0,
  generated_at: "2026-07-12T10:00:00Z",
  status: "draft",
};

const SAMPLE_CONTENT: ReportContent = {
  report_id: "r1",
  content_md: "# 周报内容\n本周完成任务。",
  file_size: 100,
};

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("ReportViewer", () => {
  beforeEach(() => {
    mockUseReportContent.mockReturnValue({
      data: SAMPLE_CONTENT,
      isLoading: false,
    });
    mockUseReportVersions.mockReturnValue({ data: [], isLoading: false });
    mockUpdateContent.mockClear();
    mockUpdateReport.mockClear();
    mockDelete.mockClear();
    mockUseRestore.mockClear();
    mockConfirm.mockResolvedValue(true);
  });

  it("renders title, period, status, and preview by default", () => {
    render(wrap(<ReportViewer report={SAMPLE_REPORT} />));
    expect(screen.getByTestId("report-viewer")).toBeInTheDocument();
    expect(screen.getByTestId("viewer-title")).toHaveTextContent("周报标题");
    expect(screen.getByTestId("viewer-status")).toHaveTextContent("草稿");
    expect(screen.getByTestId("viewer-period")).toHaveTextContent(
      "2026-07-06 ~ 2026-07-12",
    );
    // 默认 preview 模式
    expect(screen.getByTestId("viewer-preview")).toBeInTheDocument();
  });

  it("switches to edit mode and shows textarea", () => {
    render(wrap(<ReportViewer report={SAMPLE_REPORT} />));
    fireEvent.click(screen.getByTestId("mode-edit"));
    expect(screen.getByTestId("viewer-textarea")).toBeInTheDocument();
  });

  it("toggles status between draft and final", () => {
    render(wrap(<ReportViewer report={SAMPLE_REPORT} />));
    fireEvent.click(screen.getByTestId("toggle-status"));
    expect(mockUpdateReport).toHaveBeenCalled();
    // mutate(variables, { onSuccess, onError }) — 第一个参数 = { id, input }
    const callArg = mockUpdateReport.mock.calls[0][0];
    expect(callArg.id).toBe("r1");
    expect(callArg.input.status).toBe("final");
  });

  it("opens history dialog when 历史 clicked", () => {
    render(wrap(<ReportViewer report={SAMPLE_REPORT} />));
    fireEvent.click(screen.getByTestId("open-history"));
    expect(screen.getByTestId("history-dialog")).toBeInTheDocument();
    // 因为 versions 为空 → 显示 empty
    expect(screen.getByTestId("versions-empty")).toBeInTheDocument();
  });

  it("copies content to clipboard on 复制 click", async () => {
    render(wrap(<ReportViewer report={SAMPLE_REPORT} />));
    await act(async () => {
      fireEvent.click(screen.getByTestId("copy-content"));
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      "# 周报内容\n本周完成任务。",
    );
  });

  it("deletes report with confirm and triggers onDeleted callback", async () => {
    const onDeleted = vi.fn();
    render(wrap(<ReportViewer report={SAMPLE_REPORT} onDeleted={onDeleted} />));
    fireEvent.click(screen.getByTestId("delete-viewer"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
      expect(mockDelete).toHaveBeenCalled();
    });
    // mutate(id, { onSuccess, onError }) — 第一个参数 = 'r1'
    expect(mockDelete.mock.calls[0][0]).toBe("r1");
    // 手动触发 onSuccess
    const onSuccess = mockDelete.mock.calls[0][1].onSuccess;
    act(() => onSuccess());
    expect(onDeleted).toHaveBeenCalledWith("r1");
  });
});
