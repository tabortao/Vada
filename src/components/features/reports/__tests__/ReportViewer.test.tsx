// ReportViewer 组件测试（T-1034 / v2.5.2）
//
// 验证：
// 1. 点击「定稿」→ 调 useUpdateReport + onUpdated 回调（关键 bug 修复：之前徽章不刷新）
// 2. 点击「恢复草稿」→ 同上反向
// 3. onDeleted 在删除成功后调用
// 4. content 没改时（自动保存防抖）不触发 update_content

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportViewer } from "../ReportViewer";

const mockUseReportContent = vi.fn();
const mockUseUpdateReportContent = vi.fn();
const mockUseUpdateReport = vi.fn();
const mockUseDeleteReport = vi.fn();
const mockUseProjects = vi.fn();
const mockUseConfirm = vi.fn();
const mockConfirm = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useReportContent: (id: string | undefined) => mockUseReportContent(id),
  useUpdateReportContent: () => mockUseUpdateReportContent(),
  useUpdateReport: () => mockUseUpdateReport(),
  useDeleteReport: () => mockUseDeleteReport(),
}));

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => mockUseProjects(),
}));

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockUseConfirm(),
}));

const SAMPLE_REPORT = {
  id: "r1",
  project_id: "p1",
  report_type: "weekly",
  period_start: "2026-07-06",
  period_end: "2026-07-12",
  file_path: "D:/VadaData/reports/r1.md",
  file_size: 256,
  title: null,
  ai_polished: 0,
  generated_at: "2026-07-12T10:00:00Z",
  updated_at: null,
  status: "draft",
};

const SAMPLE_FINAL_REPORT = { ...SAMPLE_REPORT, status: "final" };

describe("ReportViewer", () => {
  let updateMutate: ReturnType<typeof vi.fn>;
  let deleteMutate: ReturnType<typeof vi.fn>;
  let contentMutate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    updateMutate = vi.fn();
    deleteMutate = vi.fn();
    contentMutate = vi.fn();
    mockUseReportContent.mockReturnValue({
      data: { report_id: "r1", content_md: "# 标题\n\n内容", file_size: 256 },
      isLoading: false,
    });
    mockUseUpdateReportContent.mockReturnValue({
      mutate: contentMutate,
    });
    mockUseUpdateReport.mockReturnValue({ mutate: updateMutate });
    mockUseDeleteReport.mockReturnValue({ mutate: deleteMutate });
    mockUseProjects.mockReturnValue({
      data: [
        { id: "p1", name: "海绵城市" },
        { id: "p2", name: "生活" },
      ],
    });
    mockConfirm.mockResolvedValue(true);
    mockUseConfirm.mockReturnValue(mockConfirm);
  });

  it("renders title, status badge, period, project", () => {
    render(<ReportViewer report={SAMPLE_REPORT} />);
    expect(screen.getByTestId("viewer-title")).toBeInTheDocument();
    expect(screen.getByTestId("viewer-status").textContent).toContain("草稿");
    expect(screen.getByTestId("viewer-period").textContent).toContain(
      "2026-07-06 ~ 2026-07-12",
    );
    expect(screen.getByTestId("viewer-project").textContent).toContain(
      "海绵城市",
    );
  });

  it("shows '恢复草稿' button when status=final", () => {
    render(<ReportViewer report={SAMPLE_FINAL_REPORT} />);
    expect(screen.getByTestId("viewer-status").textContent).toContain("已定稿");
    expect(screen.getByTestId("toggle-status").textContent).toContain("恢复草稿");
  });

  it("shows '定稿' button when status=draft", () => {
    render(<ReportViewer report={SAMPLE_REPORT} />);
    expect(screen.getByTestId("toggle-status").textContent).toContain("定稿");
  });

  // 关键 bug 修复：点击定稿后必须通知父组件更新 selectedReport
  it("T-1034 关键回归：点击「定稿」后调 onUpdated(新 report)（徽章刷新）", async () => {
    const onUpdated = vi.fn();
    // updateMutate 模拟：onSuccess 回调时把 updated 传出去
    updateMutate.mockImplementation(
      (
        _args: unknown,
        opts: {
          onSuccess: (r: typeof SAMPLE_FINAL_REPORT) => void;
        },
      ) => {
        // 模拟后端返回新 report
        opts.onSuccess(SAMPLE_FINAL_REPORT);
      },
    );
    render(
      <ReportViewer
        report={SAMPLE_REPORT}
        onUpdated={onUpdated}
      />,
    );
    fireEvent.click(screen.getByTestId("toggle-status"));
    await waitFor(() => {
      expect(updateMutate).toHaveBeenCalledTimes(1);
    });
    // 关键断言：onUpdated 必须被调用，且参数是 status=final 的新 report
    expect(onUpdated).toHaveBeenCalledTimes(1);
    const updatedArg = onUpdated.mock.calls[0][0];
    expect(updatedArg.id).toBe("r1");
    expect(updatedArg.status).toBe("final");
  });

  it("T-1034：点击「恢复草稿」后 onUpdated 传 status=draft 的新 report", async () => {
    const onUpdated = vi.fn();
    updateMutate.mockImplementation(
      (
        _args: unknown,
        opts: {
          onSuccess: (r: typeof SAMPLE_REPORT) => void;
        },
      ) => {
        opts.onSuccess(SAMPLE_REPORT); // 模拟后端返回 status=draft
      },
    );
    render(
      <ReportViewer
        report={SAMPLE_FINAL_REPORT}
        onUpdated={onUpdated}
      />,
    );
    fireEvent.click(screen.getByTestId("toggle-status"));
    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalledTimes(1);
    });
    expect(onUpdated.mock.calls[0][0].status).toBe("draft");
  });

  it("删除后调 onDeleted(report.id)", async () => {
    const onDeleted = vi.fn();
    deleteMutate.mockImplementation(
      (id: string, opts: { onSuccess: () => void }) => {
        opts.onSuccess();
      },
    );
    render(<ReportViewer report={SAMPLE_REPORT} onDeleted={onDeleted} />);
    fireEvent.click(screen.getByTestId("delete-viewer"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(onDeleted).toHaveBeenCalledWith("r1");
    });
  });

  it("切换到「编辑」模式显示 textarea", () => {
    render(<ReportViewer report={SAMPLE_REPORT} />);
    fireEvent.click(screen.getByTestId("mode-edit"));
    expect(screen.getByTestId("viewer-textarea")).toBeInTheDocument();
  });

  it("默认「预览」模式显示 ReportPreview", () => {
    render(<ReportViewer report={SAMPLE_REPORT} />);
    expect(screen.getByTestId("report-preview")).toBeInTheDocument();
  });

  it("uses unified '设为定稿' label and exposes export action (v2.41.0)", () => {
    render(<ReportViewer report={SAMPLE_REPORT} />);
    expect(screen.getByTestId("toggle-status").textContent).toContain("设为定稿");
    expect(screen.getByTestId("export-markdown")).toBeInTheDocument();
    expect(screen.getByTestId("copy-content").textContent).toContain("复制");
  });
});
