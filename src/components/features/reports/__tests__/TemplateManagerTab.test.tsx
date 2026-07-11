// TemplateManagerTab 组件测试（v2.5.5 / T-1038：3 Tabs 重构）
//
// 验证：
// 1. 默认 Tab = 预览（ReportPreview 显示）
// 2. 切到「源码」Tab 后 Textarea 才出现
// 3. 切到「占位符」Tab 后 PlaceholderPicker 出现
// 4. 预览 Tab 顶部「编辑」按钮可跳到源码 Tab
// 5. 点击占位符后自动跳回源码 Tab + 模板末尾追加 `{{key}}`

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";

import { TemplateManagerTab } from "../TemplateManagerTab";

const mockConfirm = vi.fn();

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
}));

const PLACEHOLDERS = [
  { key: "项目名称", label: "{{项目名称}}", category: "项目" },
  { key: "完成率", label: "{{完成率}}", category: "项目" },
  { key: "本周完成任务列表", label: "{{本周完成任务列表}}", category: "任务" },
  { key: "用时占比", label: "{{用时占比}}", category: "收件箱" },
  { key: "收件箱用时", label: "{{收件箱用时}}", category: "收件箱" },
];

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

/**
 * 切到指定 Tab。
 *
 * **重要**：Radix Tabs 触发 `onValueChange` 需要 `userEvent.click`（v2.5.5 / T-1038 教训）。
 * `fireEvent.click` 不会触发 Radix 的内部状态切换，会导致 TabContent 一直保持隐藏。
 */
async function switchTab(testid: string) {
  const user = userEvent.setup();
  await user.click(screen.getByTestId(testid));
}

/** 切到「源码」Tab */
async function switchToSourceTab() {
  await switchTab("template-tab-source");
}

/** 切到「占位符」Tab */
async function switchToPlaceholdersTab() {
  await switchTab("template-tab-placeholders");
}

describe("TemplateManagerTab - 3 Tabs (v2.5.5)", () => {
  beforeEach(() => {
    mockConfirm.mockResolvedValue(true);
    localStorage.clear();
  });

  it("默认 Tab = 预览，显示 ReportPreview 面板（不含 Textarea）", () => {
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    // 预览 pane 应可见
    expect(screen.getByTestId("template-preview-pane")).toBeInTheDocument();
    // Radix Tabs 非 active 的 TabsContent 用 [hidden] 属性隐藏，DOM 中可能存在但不可见
    const ta = screen.queryByTestId("template-textarea");
    if (ta) {
      expect(ta).not.toBeVisible();
    }
    // 占位符 pane 不应可见
    const ph = screen.queryByTestId("placeholder-picker");
    if (ph) {
      expect(ph).not.toBeVisible();
    }
  });

  it("切到「源码」Tab 后 Textarea 出现", async () => {
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    await switchToSourceTab();
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta).toBeVisible();
    expect(ta.value).toContain("周报");
    expect(ta.value).toContain("{{报告周期}}");
  });

  it("切到「占位符」Tab 后 PlaceholderPicker 出现，显示所有占位符", async () => {
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    await switchToPlaceholdersTab();
    // 用时占比 / 收件箱用时 等 v2.5.5 新增占位符可见
    expect(screen.getByTestId("placeholder-用时占比")).toBeInTheDocument();
    expect(screen.getByTestId("placeholder-收件箱用时")).toBeInTheDocument();
    expect(screen.getByTestId("placeholder-项目名称")).toBeInTheDocument();
  });

  it("预览 Tab 的「编辑」按钮可跳到源码 Tab", async () => {
    const user = userEvent.setup();
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    // 默认在预览 Tab
    expect(screen.getByTestId("template-edit-from-preview")).toBeInTheDocument();
    await user.click(screen.getByTestId("template-edit-from-preview"));
    // 跳到源码 Tab
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta).toBeVisible();
  });

  it("点击占位符后自动跳到源码 Tab + 模板末尾追加 {{key}}", async () => {
    const user = userEvent.setup();
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    // 先切到占位符 Tab
    await user.click(screen.getByTestId("template-tab-placeholders"));
    // 点「用时占比」占位符
    await user.click(screen.getByTestId("placeholder-用时占比"));
    // 应自动跳到源码 Tab + 模板末尾追加
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta).toBeVisible();
    expect(ta.value.trim().endsWith("{{用时占比}}")).toBe(true);
  });

  it("占位符列表为空时显示 Loading 提示", async () => {
    render(wrap(<TemplateManagerTab placeholders={[]} />));
    await switchToPlaceholdersTab();
    expect(screen.getByTestId("template-placeholders-loading")).toBeInTheDocument();
  });

  it("切换模板类型（周报 / 月报）后自动重置到预览 Tab", async () => {
    const user = userEvent.setup();
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    // 切到源码 Tab
    await switchToSourceTab();
    expect(screen.getByTestId("template-textarea")).toBeVisible();
    // 切到 monthly 类型
    await user.click(screen.getByTestId("template-type-select"));
    await user.click(screen.getByTestId("template-type-monthly"));
    // 应自动重置到预览 Tab（Textarea 不再可见，但可能存在于 DOM）
    expect(screen.getByTestId("template-preview-pane")).toBeInTheDocument();
    const ta = screen.queryByTestId("template-textarea");
    if (ta) {
      expect(ta).not.toBeVisible();
    }
  });
});

describe("TemplateManagerTab - 基础功能（兼容 v2.5.4 测试）", () => {
  beforeEach(() => {
    mockConfirm.mockResolvedValue(true);
    localStorage.clear();
  });

  it("切到源码 Tab 后渲染默认 weekly 模板", async () => {
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    await switchToSourceTab();
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta.value).toContain("周报");
    expect(ta.value).toContain("{{报告周期}}");
  });

  it("切换模板类型（weekly → monthly）", async () => {
    const user = userEvent.setup();
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    await switchToSourceTab();
    // 默认 weekly
    let ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta.value).toContain("周报");
    // 切到 monthly
    await user.click(screen.getByTestId("template-type-select"));
    await user.click(screen.getByTestId("template-type-monthly"));
    // v2.5.5：切换类型后会自动重置到「预览」Tab（useEffect），需重新切到「源码」才能拿到 Textarea
    await switchToSourceTab();
    ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta.value).toContain("月报");
  });

  it("保存模板到 localStorage", async () => {
    const user = userEvent.setup();
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    await switchToSourceTab();
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "# 自定义 {{项目名称}}" } });
    await user.click(screen.getByTestId("template-save"));
    const stored = localStorage.getItem("vada.report.templates.weekly");
    expect(stored).toBe("# 自定义 {{项目名称}}");
  });

  it("恢复默认模板（confirm 返回 true）", async () => {
    const user = userEvent.setup();
    render(wrap(<TemplateManagerTab placeholders={PLACEHOLDERS} />));
    await switchToSourceTab();
    const ta = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: "我的自定义" } });
    await user.click(screen.getByTestId("template-reset"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
    });
    const ta2 = screen.getByTestId("template-textarea") as HTMLTextAreaElement;
    expect(ta2.value).toContain("周报");
  });
});
