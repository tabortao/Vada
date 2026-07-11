// AutoGenerateButton 组件测试（T-1027 / v2.4.0）

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AutoGenerateButton } from "../AutoGenerateButton";

const mockRun = vi.fn();
const mockRunAi = vi.fn();
const mockConfirm = vi.fn();
const mockUseAutoGenerateReport = vi.fn();
const mockUseAiGenerateReport = vi.fn();
const mockUseConfirm = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useAutoGenerateReport: () => mockUseAutoGenerateReport(),
  useAiGenerateReport: () => mockUseAiGenerateReport(),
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
    mockRunAi.mockResolvedValue(SAMPLE_REPORT);
    mockUseAutoGenerateReport.mockReturnValue({
      run: mockRun,
      isPending: false,
      error: null,
    });
    mockUseAiGenerateReport.mockReturnValue({
      run: mockRunAi,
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
    // v2.5.2 / T-1033：默认 scope（未传）走全局 → project_id 必须为 null
    expect(arg.input.project_id).toBeNull();
  });

  // v2.5.2 / T-1033：scope 透传到后端 aggregate 的 project_id
  it("passes scope.kind='project' project_id to run (项目聚合)", async () => {
    const onSuccess = vi.fn();
    render(
      <AutoGenerateButton
        reportType="weekly"
        range={{ start: "2026-07-06", end: "2026-07-12" }}
        template="# T"
        scope={{ kind: "project", project_id: "p-123" }}
        onSuccess={onSuccess}
      />,
    );
    fireEvent.click(screen.getByTestId("auto-generate"));
    await waitFor(() => {
      expect(mockRun).toHaveBeenCalledTimes(1);
    });
    const arg = mockRun.mock.calls[0][0];
    expect(arg.input.project_id).toBe("p-123");
    // data-project-id 也带上了（用于集成测试断言）
    const btn = screen.getByTestId("auto-generate");
    expect(btn.getAttribute("data-scope")).toBe("project");
    expect(btn.getAttribute("data-project-id")).toBe("p-123");
  });

  // v2.5.2 / T-1033：scope.kind='all' 时 project_id 为 null
  it("passes scope.kind='all' project_id=null to run (全局聚合)", async () => {
    render(
      <AutoGenerateButton
        reportType="monthly"
        range={{ start: "2026-07-01", end: "2026-07-31" }}
        template="# T"
        scope={{ kind: "all" }}
        onSuccess={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId("auto-generate"));
    await waitFor(() => {
      expect(mockRun).toHaveBeenCalledTimes(1);
    });
    const arg = mockRun.mock.calls[0][0];
    expect(arg.input.project_id).toBeNull();
    expect(screen.getByTestId("auto-generate").getAttribute("data-scope")).toBe(
      "all",
    );
  });

  // v2.5.2 / T-1033：scope 为 undefined 时 fallback 到 all（向后兼容）
  it("scope=undefined falls back to 'all' (backward compat)", async () => {
    render(
      <AutoGenerateButton
        reportType="yearly"
        range={{ start: "2026-01-01", end: "2026-12-31" }}
        template="# T"
        onSuccess={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId("auto-generate"));
    await waitFor(() => {
      expect(mockRun).toHaveBeenCalledTimes(1);
    });
    const arg = mockRun.mock.calls[0][0];
    expect(arg.input.project_id).toBeNull();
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
