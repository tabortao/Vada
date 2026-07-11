// ReportEditor 组件测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportEditor } from "../ReportEditor";

// Mock hooks
const mockRender = vi.fn();
const mockUpdateContent = vi.fn();
const mockMarkPolished = vi.fn();

vi.mock("@/hooks/useReports", () => ({
  useRenderReport: () => ({ mutate: mockRender, isPending: false }),
  useUpdateReportContent: () => ({ mutate: mockUpdateContent, isPending: false }),
  useMarkReportPolished: () => ({ mutate: mockMarkPolished, isPending: false }),
}));

// Mock lib/tauri
vi.mock("@/lib/tauri", () => ({
  call: vi.fn(),
}));

const PLACEHOLDERS = [
  { key: "项目名称", label: "{{项目名称}}", category: "项目" },
  { key: "完成率", label: "{{完成率}}", category: "项目" },
  { key: "本周完成任务列表", label: "{{本周完成任务列表}}", category: "任务" },
];

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

describe("ReportEditor", () => {
  beforeEach(() => {
    mockRender.mockClear();
    mockUpdateContent.mockClear();
    mockMarkPolished.mockClear();
  });

  it("renders editor with title and period", () => {
    render(
      wrap(
        <ReportEditor
          reportType="weekly"
          periodStart="2026-07-06"
          periodEnd="2026-07-12"
          placeholders={PLACEHOLDERS}
          title="周报"
        />,
      ),
    );
    expect(screen.getByTestId("report-editor")).toBeInTheDocument();
    expect(screen.getByText("周报")).toBeInTheDocument();
    expect(screen.getByText(/2026-07-06 ~ 2026-07-12/)).toBeInTheDocument();
  });

  it("renders template textarea with default template", () => {
    render(
      wrap(
        <ReportEditor
          reportType="weekly"
          periodStart="2026-07-06"
          periodEnd="2026-07-12"
          placeholders={PLACEHOLDERS}
          defaultTemplate="# 默认 {{项目名称}}"
        />,
      ),
    );
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta.value).toContain("默认 {{项目名称}}");
  });

  it("renders preview with rendered content", () => {
    render(
      wrap(
        <ReportEditor
          reportType="weekly"
          periodStart="2026-07-06"
          periodEnd="2026-07-12"
          placeholders={PLACEHOLDERS}
          defaultTemplate="# {{项目名称}} · 完成率 {{完成率}}% · {{本周完成任务列表}}"
          values={{ 项目名称: "Vada", 完成率: 80 }}
        />,
      ),
    );
    const preview = screen.getByTestId("preview-content");
    expect(preview).toHaveTextContent("Vada");
    expect(preview).toHaveTextContent("80%");
    // 残留占位符（不在 values 中）应保留原样
    expect(preview).toHaveTextContent("{{本周完成任务列表}}");
  });

  it("calls render on save click", () => {
    render(
      wrap(
        <ReportEditor
          reportType="weekly"
          periodStart="2026-07-06"
          periodEnd="2026-07-12"
          placeholders={PLACEHOLDERS}
          defaultTemplate="# 测试"
        />,
      ),
    );
    fireEvent.click(screen.getByTestId("save-report"));
    expect(mockRender).toHaveBeenCalledTimes(1);
    const arg = mockRender.mock.calls[0][0];
    expect(arg.report_type).toBe("weekly");
    expect(arg.period_start).toBe("2026-07-06");
    expect(arg.template).toBe("# 测试");
  });

  it("inserts placeholder key when clicked", () => {
    render(
      wrap(
        <ReportEditor
          reportType="weekly"
          periodStart="2026-07-06"
          periodEnd="2026-07-12"
          placeholders={PLACEHOLDERS}
          defaultTemplate=""
        />,
      ),
    );
    fireEvent.click(screen.getByTestId("placeholder-项目名称"));
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta.value).toBe("{{项目名称}}");
  });

  it("shows used placeholder count badge", () => {
    render(
      wrap(
        <ReportEditor
          reportType="weekly"
          periodStart="2026-07-06"
          periodEnd="2026-07-12"
          placeholders={PLACEHOLDERS}
          defaultTemplate="{{项目名称}} - {{完成率}}"
        />,
      ),
    );
    expect(screen.getByText("已用 2 占位符")).toBeInTheDocument();
  });

  it("hides preview when toggle clicked", () => {
    render(
      wrap(
        <ReportEditor
          reportType="weekly"
          periodStart="2026-07-06"
          periodEnd="2026-07-12"
          placeholders={PLACEHOLDERS}
          defaultTemplate="# 标题"
        />,
      ),
    );
    expect(screen.getByTestId("report-preview")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("toggle-preview"));
    expect(screen.queryByTestId("report-preview")).not.toBeInTheDocument();
  });
});
