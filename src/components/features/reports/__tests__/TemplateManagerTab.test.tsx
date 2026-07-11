// TemplateManagerTab 组件测试

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TemplateManagerTab } from "../TemplateManagerTab";

const mockConfirm = vi.fn();

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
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

describe("TemplateManagerTab", () => {
  beforeEach(() => {
    mockConfirm.mockResolvedValue(true);
    localStorage.clear();
  });

  it("renders with default template for weekly", () => {
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    expect(screen.getByTestId("template-manager-tab")).toBeInTheDocument();
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta.value).toContain("周报");
    expect(ta.value).toContain("{{报告周期}}");
  });

  it("switches between template types", () => {
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    // 默认 weekly
    let ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta.value).toContain("周报");
    // 切到 monthly
    fireEvent.click(screen.getByTestId("template-type-select"));
    fireEvent.click(screen.getByTestId("template-type-monthly"));
    ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta.value).toContain("月报");
  });

  it("saves template to localStorage on save", () => {
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "# 自定义 {{项目名称}}" } });
    fireEvent.click(screen.getByTestId("template-save"));
    // localStorage 写入
    const stored = localStorage.getItem("vada.report.templates.weekly");
    expect(stored).toBe("# 自定义 {{项目名称}}");
  });

  it("resets to default template on confirm", async () => {
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    // 先改成自定义
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "我的自定义" } });
    // 点恢复默认
    fireEvent.click(screen.getByTestId("template-reset"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
    });
    // 恢复后内容 = 默认
    const ta2 = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta2.value).toContain("周报");
  });
});
