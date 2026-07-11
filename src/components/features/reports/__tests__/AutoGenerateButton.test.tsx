// AutoGenerateButton 组件测试（T-1027 / v2.4.0）

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AutoGenerateButton } from "../AutoGenerateButton";

const mockRun = vi.fn();
const mockConfirm = vi.fn();
const mockUseAutoGenerateReport = vi.fn();
const mockUseConfirm = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useAutoGenerateReport: () => mockUseAutoGenerateReport(),
}));

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockUseConfirm(),
}));

describe("AutoGenerateButton", () => {
  const SAMPLE_REPORT = {
    id: "r1",
    project_id: null,
    report_type: "weekly",
    period_start: "2026-07-06",
    period_end: "2026-07-12",
    file_path: null,
    content_md: "# 周报\n已生成",
    ai_polished: 0,
    generated_at: "2026-07-12T10:00:00Z",
    status: "draft",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockConfirm.mockResolvedValue(true);
    mockUseConfirm.mockReturnValue(mockConfirm);
    mockRun.mockResolvedValue(SAMPLE_REPORT);
    mockUseAutoGenerateReport.mockReturnValue({
      run: mockRun,
      isPending: false,
      error: null,
    });
  });

  it("disables button when range is null", () => {
    render(
      <AutoGenerateButton
        reportType="weekly"
        range={null}
        template="# T"
        onSuccess={() => {}}
      />,
    );
    const btn = screen.getByTestId("auto-generate");
    expect(btn).toBeDisabled();
  });

  it("opens confirm dialog when clicked", async () => {
    render(
      <AutoGenerateButton
        reportType="weekly"
        range={{ start: "2026-07-06", end: "2026-07-12" }}
        template="# T"
        onSuccess={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId("auto-generate"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalledTimes(1);
    });
  });

  it("calls run and triggers onSuccess after confirm", async () => {
    const onSuccess = vi.fn();
    render(
      <AutoGenerateButton
        reportType="weekly"
        range={{ start: "2026-07-06", end: "2026-07-12" }}
        template="# T"
        onSuccess={onSuccess}
      />,
    );
    fireEvent.click(screen.getByTestId("auto-generate"));
    await waitFor(() => {
      expect(mockRun).toHaveBeenCalledTimes(1);
      expect(onSuccess).toHaveBeenCalledWith(SAMPLE_REPORT);
    });
    const arg = mockRun.mock.calls[0][0];
    expect(arg.input.report_type).toBe("weekly");
    expect(arg.input.period_start).toBe("2026-07-06");
    expect(arg.template).toBe("# T");
  });

  it("does not call run when user cancels", async () => {
    mockConfirm.mockResolvedValue(false);
    render(
      <AutoGenerateButton
        reportType="weekly"
        range={{ start: "2026-07-06", end: "2026-07-12" }}
        template="# T"
        onSuccess={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId("auto-generate"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
    });
    expect(mockRun).not.toHaveBeenCalled();
  });

  it("shows loading state when isPending", () => {
    mockUseAutoGenerateReport.mockReturnValue({
      run: mockRun,
      isPending: true,
      error: null,
    });
    render(
      <AutoGenerateButton
        reportType="weekly"
        range={{ start: "2026-07-06", end: "2026-07-12" }}
        template="# T"
        onSuccess={() => {}}
      />,
    );
    const btn = screen.getByTestId("auto-generate");
    expect(btn).toBeDisabled();
    expect(btn.textContent).toContain("生成中");
  });

  it("shows error message when run throws", async () => {
    mockRun.mockRejectedValue(new Error("IPC 失败"));
    render(
      <AutoGenerateButton
        reportType="weekly"
        range={{ start: "2026-07-06", end: "2026-07-12" }}
        template="# T"
        onSuccess={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId("auto-generate"));
    await waitFor(() => {
      expect(screen.getByTestId("auto-generate-error")).toBeInTheDocument();
    });
    expect(screen.getByTestId("auto-generate-error").textContent).toContain("IPC 失败");
  });
});
