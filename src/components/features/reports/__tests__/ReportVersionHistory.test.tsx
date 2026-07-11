// ReportVersionHistory 组件测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportVersionHistory } from "../ReportVersionHistory";
import type { ReportVersion } from "@/types/report";

const mockRestore = vi.fn();
const mockConfirm = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useReportVersions: () => ({ data: VERSIONS, isLoading: false }),
  useRestoreReportVersion: () => ({ mutate: mockRestore, isPending: false }),
}));

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
}));

const VERSIONS: ReportVersion[] = [
  {
    id: "v3",
    report_id: "r1",
    content_md: "最近编辑内容",
    reason: "edit",
    created_at: "2026-07-12T10:00:00Z",
    created_by: "user",
  },
  {
    id: "v2",
    report_id: "r1",
    content_md: "AI 润色后",
    reason: "ai_polish",
    created_at: "2026-07-11T15:00:00Z",
    created_by: "ai",
  },
  {
    id: "v1",
    report_id: "r1",
    content_md: "初始版本",
    reason: "initial",
    created_at: "2026-07-10T09:00:00Z",
    created_by: "user",
  },
];

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("ReportVersionHistory", () => {
  beforeEach(() => {
    mockRestore.mockClear();
    mockConfirm.mockResolvedValue(true);
  });

  it("renders version list with reasons and creators", () => {
    render(wrap(<ReportVersionHistory reportId="r1" />));
    expect(screen.getByTestId("version-history")).toBeInTheDocument();
    // 三条版本
    expect(screen.getByTestId("version-item-v3")).toBeInTheDocument();
    expect(screen.getByTestId("version-item-v2")).toBeInTheDocument();
    expect(screen.getByTestId("version-item-v1")).toBeInTheDocument();
    // 原因标签
    expect(screen.getAllByText("编辑").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("AI 润色").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("初始").length).toBeGreaterThanOrEqual(1);
    // 创建者
    expect(screen.getAllByText(/用户|AI/).length).toBeGreaterThan(0);
  });

  it("marks first version as latest and disables its restore", () => {
    render(wrap(<ReportVersionHistory reportId="r1" />));
    const latest = screen.getByTestId("version-latest");
    expect(latest).toBeInTheDocument();
    expect(latest).toHaveTextContent("当前");
    // 第一条恢复按钮应禁用
    const latestRestore = screen.getByTestId("version-restore-v3");
    expect(latestRestore).toBeDisabled();
  });

  it("calls restore with confirm on click", async () => {
    render(wrap(<ReportVersionHistory reportId="r1" />));
    // 点击 v2 的恢复
    fireEvent.click(screen.getByTestId("version-restore-v2"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
      expect(mockRestore).toHaveBeenCalled();
    });
    // 第一个参数 = { id, version_id }
    expect(mockRestore.mock.calls[0][0]).toEqual({ id: "r1", version_id: "v2" });
  });
});
