/**
 * QuickAddWindow 组件测试（v2.7.7 / T-1100 第八次迭代）
 *
 * v2.7.7 关键变更：
 * - **彻底禁用 webview 滚动条**（`html.quick-add-window *::-webkit-scrollbar { display: none }`）
 * - **移除 textarea 的 `scrollbar-thin` 类**（WebView2 上 scrollbar-width:thin 不生效）
 * - **card 内边距 p-3.5 → p-3**（更紧凑）
 * - **icon-row gap 1 → gap-0.5**（更紧凑）
 * - **picker 列表 max-h-48 → max-h-56**（让更多项目可见）
 *
 * v2.7.6 关键变更：
 * - **picker 改为内联下拉**（替代独立 Tauri 子窗口）：解决"一闪就消失"问题
 * - **CSS 禁用 WebView 滚动条**（`html.quick-add-window { overflow: hidden }`）
 * - **新增"添加"按钮**（参考滴答清单）：主操作，匹配 `Enter` 行为
 * - **AI 按钮改为 icon-only**（次要操作，放在"添加"左侧）
 * - **窗口初始高度 90 → 120**：避免初始内容溢出
 * - **picker 路由从 App.tsx 移除**：v2.7.5 修复路由缺失，v2.7.6 整体废弃
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import { QuickAddWindow } from "../QuickAddWindow";
import { call } from "@/lib/tauri";

vi.mock("@/lib/tauri", () => ({
  call: vi.fn(),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn().mockImplementation(() => Promise.resolve(() => {})),
}));

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({
    data: [
      { id: "proj-1", name: "海绵城市项目", color: "#5B5BD6" },
      { id: "proj-2", name: "绿色建筑评估", color: "#10B981" },
    ],
  }),
}));

vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({
    data: [
      { id: "tag-1", name: "重要", color: "#F87171" },
      { id: "tag-2", name: "紧急", color: "#F59E0B" },
    ],
  }),
}));

const mockCall = vi.mocked(call);

function renderWithProviders() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <QuickAddWindow />
    </QueryClientProvider>
  );
}

describe("QuickAddWindow (v2.7.6)", () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockCall.mockImplementation(async (cmd: string) => {
      if (cmd === "ai_extract_task") {
        return {
          title: "买菜",
          description: "买菜",
          due_date: null,
        };
      }
      if (cmd === "task_create") {
        return {
          id: "task-1",
          title: "买菜",
          description: null,
          priority: 2,
          status: "todo",
          due_date: null,
          started_at: null,
          completed_at: null,
          estimated_minutes: null,
          actual_minutes: null,
          is_favorite: false,
          inbox: true,
          project_id: null,
          created_at: "2026-07-18T00:00:00.000Z",
          updated_at: "2026-07-18T00:00:00.000Z",
          tag_ids: [],
        };
      }
      if (cmd === "quick_add_hide") return null;
      if (cmd === "quick_add_set_height") return null;
      return null;
    });
  });

  afterEach(() => {
    cleanup();
    expect(document.documentElement.classList.contains("quick-add-window")).toBe(false);
    expect(document.body.classList.contains("quick-add-window")).toBe(false);
    vi.restoreAllMocks();
  });

  it("渲染：textarea 输入框 + 3 个 icon-only 按钮 + AI 按钮 + 添加按钮", async () => {
    const { container } = renderWithProviders();
    const input = container.querySelector('[data-testid="quick-add-input"]');
    expect(input).toBeTruthy();
    expect(input?.tagName).toBe("TEXTAREA");
    expect(container.querySelector('[data-testid="quick-add-icon-row"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="quick-add-project-btn"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="quick-add-tag-btn"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="quick-add-priority-btn"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="quick-add-ai-btn"]')).toBeTruthy();
    // v2.7.6 新增：添加按钮
    expect(container.querySelector('[data-testid="quick-add-submit-btn"]')).toBeTruthy();
  });

  it("placeholder 为「准备做什么」", async () => {
    const { container } = renderWithProviders();
    const input = container.querySelector(
      '[data-testid="quick-add-input"]'
    ) as HTMLTextAreaElement;
    expect(input).toBeTruthy();
    expect(input.placeholder).toBe("准备做什么");
  });

  it("textarea 默认 min-h-[60px]（2 行高度）", async () => {
    const { container } = renderWithProviders();
    const input = container.querySelector(
      '[data-testid="quick-add-input"]'
    ) as HTMLTextAreaElement;
    expect(input).toBeTruthy();
    expect(input.className).toContain("min-h-[60px]");
    expect(input.getAttribute("rows")).toBe("2");
  });

  it("3 个底部按钮为 icon-only（无文字）", async () => {
    const { container } = renderWithProviders();
    const projectBtn = container.querySelector(
      '[data-testid="quick-add-project-btn"]'
    ) as HTMLElement;
    expect(projectBtn).toBeTruthy();
    expect(projectBtn.textContent?.trim() ?? "").toBe("");

    const tagBtn = container.querySelector('[data-testid="quick-add-tag-btn"]') as HTMLElement;
    expect(tagBtn).toBeTruthy();
    expect(tagBtn.textContent?.trim() ?? "").toBe("");

    const priorityBtn = container.querySelector(
      '[data-testid="quick-add-priority-btn"]'
    ) as HTMLElement;
    expect(priorityBtn).toBeTruthy();
    expect(priorityBtn.textContent?.trim() ?? "").toBe("");
  });

  it("v2.7.6 新增：AI 按钮为 icon-only（无 AI 文字）", async () => {
    const { container } = renderWithProviders();
    const aiBtn = container.querySelector(
      '[data-testid="quick-add-ai-btn"]'
    ) as HTMLElement;
    expect(aiBtn).toBeTruthy();
    // v2.7.6：AI 按钮改为 icon-only，不应包含"AI"文字
    expect(aiBtn.textContent?.trim() ?? "").toBe("");
  });

  it("v2.7.6 新增：添加按钮包含「添加」文字", async () => {
    const { container } = renderWithProviders();
    const submitBtn = container.querySelector(
      '[data-testid="quick-add-submit-btn"]'
    ) as HTMLElement;
    expect(submitBtn).toBeTruthy();
    expect(submitBtn.textContent).toContain("添加");
  });

  it("icon-only 按钮通过 title/aria-label 暴露语义", async () => {
    const { container } = renderWithProviders();
    const projectBtn = container.querySelector(
      '[data-testid="quick-add-project-btn"]'
    ) as HTMLElement;
    const tagBtn = container.querySelector('[data-testid="quick-add-tag-btn"]') as HTMLElement;
    const priorityBtn = container.querySelector(
      '[data-testid="quick-add-priority-btn"]'
    ) as HTMLElement;
    expect(projectBtn.getAttribute("title")).toBe("收件箱");
    expect(projectBtn.getAttribute("aria-label")).toBe("收件箱");
    expect(tagBtn.getAttribute("title")).toBe("选择标签");
    expect(priorityBtn.getAttribute("title")).toBe("选择优先级");
  });

  it("未选中时按钮有 data-selected=\"false\"", async () => {
    const { container } = renderWithProviders();
    const projectBtn = container.querySelector(
      '[data-testid="quick-add-project-btn"]'
    ) as HTMLElement;
    const tagBtn = container.querySelector('[data-testid="quick-add-tag-btn"]') as HTMLElement;
    const priorityBtn = container.querySelector(
      '[data-testid="quick-add-priority-btn"]'
    ) as HTMLElement;
    expect(projectBtn.getAttribute("data-selected")).toBe("false");
    expect(tagBtn.getAttribute("data-selected")).toBe("false");
    expect(priorityBtn.getAttribute("data-selected")).toBe("false");
  });

  it("卡片有 shadow-sm（v2.7.6 新增的微阴影）", async () => {
    const { container } = renderWithProviders();
    const card = container.querySelector('[data-testid="quick-add-card"]') as HTMLElement;
    expect(card).toBeTruthy();
    // v2.7.6：使用 shadow-sm 取代 v2.7.5 之前的 shadow-2xl
    expect(card.className).toContain("shadow-sm");
    // 仍不应有 shadow-2xl（修复"圆角旁直角阴影"问题）
    expect(card.className).not.toContain("shadow-2xl");
  });

  it("图标行使用 mt-auto 贴底 + shrink-0 不可压缩", async () => {
    const { container } = renderWithProviders();
    const iconRow = container.querySelector(
      '[data-testid="quick-add-icon-row"]'
    ) as HTMLElement;
    expect(iconRow).toBeTruthy();
    expect(iconRow.className).toContain("mt-auto");
    expect(iconRow.className).toContain("shrink-0");
  });

  it("textarea 始终撑高（取消 MAX_LINES 上限）", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    const input = container.querySelector(
      '[data-testid="quick-add-input"]'
    ) as HTMLTextAreaElement;
    const longText = Array.from({ length: 10 }, (_, i) => `第${i + 1}行`).join("\n");
    fireEvent.change(input, { target: { value: longText } });
    await waitFor(() => {
      expect(input.style.height).not.toBe("");
    });
    const heightPx = parseInt(input.style.height, 10);
    expect(heightPx).toBeGreaterThanOrEqual(10 * 22 + 16);
    expect(input.style.overflowY).not.toBe("auto");
  });

  // =====================================================================
  // v2.7.7 关键变更：彻底禁用 webview 滚动条
  // =====================================================================

  it("v2.7.7：textarea 不再有 scrollbar-thin 类（v2.7.6 残留）", async () => {
    const { container } = renderWithProviders();
    const input = container.querySelector(
      '[data-testid="quick-add-input"]'
    ) as HTMLTextAreaElement;
    expect(input).toBeTruthy();
    // v2.7.7：移除 scrollbar-thin，改用 overflow-hidden + autoResize
    expect(input.className).not.toContain("scrollbar-thin");
    // v2.7.7：textarea 显式设置 overflow-hidden
    expect(input.className).toContain("overflow-hidden");
  });

  it("v2.7.7：card 内边距收紧（p-3.5 → p-3）", async () => {
    const { container } = renderWithProviders();
    const card = container.querySelector('[data-testid="quick-add-card"]') as HTMLElement;
    expect(card).toBeTruthy();
    // v2.7.7：内边距从 p-3.5 改回 p-3，整体更紧凑
    expect(card.className).toContain("p-3");
    expect(card.className).not.toContain("p-3.5");
  });

  it("v2.7.7：icon-row 间距更紧凑（gap-1 → gap-0.5）", async () => {
    const { container } = renderWithProviders();
    const iconRow = container.querySelector(
      '[data-testid="quick-add-icon-row"]'
    ) as HTMLElement;
    expect(iconRow).toBeTruthy();
    // v2.7.7：图标按钮间距从 gap-1 改为 gap-0.5，更紧凑
    expect(iconRow.className).toContain("gap-0.5");
  });

  it("不自动调用 quick_add_clipboard_read（取消自动粘贴）", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(mockCall).not.toHaveBeenCalledWith("quick_add_clipboard_read", expect.anything());
  });

  it("默认项目按钮显示 Inbox 图标（收件箱）", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    const projectBtn = container.querySelector(
      '[data-testid="quick-add-project-btn"]'
    ) as HTMLElement;
    expect(projectBtn.querySelector("svg")).toBeTruthy();
    expect(projectBtn.getAttribute("title")).toBe("收件箱");
  });

  // =====================================================================
  // v2.7.6 关键变更：内联 picker 下拉测试
  // =====================================================================

  it("v2.7.6 关键变更：点项目图标 → 展开内联下拉（不调 quick_add_picker_show）", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-project-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-project-btn"));
    await waitFor(() => {
      // 内联下拉出现
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeTruthy();
    });
    // 关键：v2.7.6 不再调任何 picker_* 命令
    expect(mockCall).not.toHaveBeenCalledWith("quick_add_picker_show", expect.anything());
  });

  it("v2.7.6：项目下拉包含收件箱 + 2 个项目", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-project-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-project-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeTruthy();
    });
    // 收件箱
    expect(container.querySelector('[data-testid="quick-add-picker-inline-inbox"]')).toBeTruthy();
    // 海绵城市项目 + 绿色建筑评估
    expect(container.querySelector('[data-testid="quick-add-picker-inline-project-proj-1"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="quick-add-picker-inline-project-proj-2"]')).toBeTruthy();
  });

  it("v2.7.6：选中项目 → 关闭下拉 + 更新按钮状态", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-project-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-project-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-project-proj-1"]')).toBeTruthy();
    });
    fireEvent.click(container.querySelector('[data-testid="quick-add-picker-inline-project-proj-1"]')!);
    // 下拉应关闭
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    // 按钮状态应更新
    const projectBtn = container.querySelector(
      '[data-testid="quick-add-project-btn"]'
    ) as HTMLElement;
    expect(projectBtn.getAttribute("data-selected")).toBe("true");
    expect(projectBtn.getAttribute("title")).toBe("海绵城市项目");
  });

  it("v2.7.6：点标签图标 → 展开标签下拉", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-tag-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-tag-btn"));
    await waitFor(() => {
      const inline = container.querySelector('[data-testid="quick-add-picker-inline"]');
      expect(inline).toBeTruthy();
      expect(inline?.getAttribute("data-picker-type")).toBe("tag");
    });
  });

  it("v2.7.6：点优先级图标 → 展开优先级下拉", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-priority-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-priority-btn"));
    await waitFor(() => {
      const inline = container.querySelector('[data-testid="quick-add-picker-inline"]');
      expect(inline).toBeTruthy();
      expect(inline?.getAttribute("data-picker-type")).toBe("priority");
    });
    // 4 个优先级 + 1 个"未指定"清除项
    for (let i = 0; i < 4; i++) {
      expect(container.querySelector(`[data-testid="quick-add-picker-inline-priority-${i}"]`)).toBeTruthy();
    }
    expect(container.querySelector('[data-testid="quick-add-picker-inline-priority-clear"]')).toBeTruthy();
  });

  it("v2.7.6：选中优先级 → 关闭下拉 + 更新按钮", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-priority-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-priority-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-priority-0"]')).toBeTruthy();
    });
    fireEvent.click(container.querySelector('[data-testid="quick-add-picker-inline-priority-0"]')!);
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    const priorityBtn = container.querySelector(
      '[data-testid="quick-add-priority-btn"]'
    ) as HTMLElement;
    expect(priorityBtn.getAttribute("data-selected")).toBe("true");
  });

  it("v2.7.6：ESC 键 → 关闭下拉（不关闭窗口）", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-project-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-project-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeTruthy();
    });
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    // 窗口应未关闭
    expect(mockCall).not.toHaveBeenCalledWith("quick_add_hide", expect.anything());
  });

  it("v2.7.6：无下拉时 ESC → 关闭窗口", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("quick_add_hide");
    });
  });

  it("v2.7.6：点外部 → 关闭下拉（document mousedown 监听）", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-project-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-project-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeTruthy();
    });
    // 点 textarea 外部区域（document.body）
    fireEvent.mouseDown(document.body);
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
  });

  it("v2.7.6：点击同一个图标再次 → 关闭下拉（toggle 行为）", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-project-btn")).toBeInTheDocument();
    });
    const btn = screen.getByTestId("quick-add-project-btn");
    fireEvent.click(btn); // 打开
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeTruthy();
    });
    fireEvent.click(btn); // 关闭
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
  });

  it("v2.7.6：v2.7.5 的 picker 路由修复已废弃（App.tsx 中不应再有 /quick-add-picker）", async () => {
    // v2.7.5 修复了路由缺失；v2.7.6 整体废弃 picker 独立子窗口
    const fs = await import("fs");
    const path = await import("path");
    const appSource = fs.readFileSync(
      path.join(process.cwd(), "src", "App.tsx"),
      "utf-8"
    );
    // App.tsx 中不应再有任何 /quick-add-picker 路由声明
    expect(appSource).not.toMatch(/<Route\s+path=["']\/quick-add-picker["']/);
    // 也不应再 import QuickAddPicker
    expect(appSource).not.toMatch(/import\s+\{\s*QuickAddPicker\s*\}/);
  });

  // =====================================================================
  // 任务提交相关测试（v2.7.6 保留）
  // =====================================================================

  it("Enter 提交时 description 用用户原文（input.trim()）", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    const userInput = "  明天下午 3 点给张总打电话  ";
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: userInput },
    });
    fireEvent.keyDown(screen.getByTestId("quick-add-input"), { key: "Enter" });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "task_create",
        expect.objectContaining({
          input: expect.objectContaining({
            title: "明天下午 3 点给张总打电话",
            description: "明天下午 3 点给张总打电话",
            inbox: true,
            project_id: null,
          }),
        })
      );
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("quick_add_hide");
    });
  });

  it("v2.7.6 新增：点击提交按钮 → 提交任务（与 Enter 等价）", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "买菜" },
    });
    fireEvent.click(screen.getByTestId("quick-add-submit-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "task_create",
        expect.objectContaining({
          input: expect.objectContaining({
            title: "买菜",
            description: "买菜",
          }),
        })
      );
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("quick_add_hide");
    });
  });

  it("Enter 键 + 输入框为空 → toast 错误，不创建", async () => {
    const errorSpy = vi.spyOn(toast, "error").mockImplementation(() => "");
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.keyDown(screen.getByTestId("quick-add-input"), { key: "Enter" });
    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith("请先输入任务内容");
    });
    expect(mockCall).not.toHaveBeenCalledWith("task_create", expect.anything());
  });

  it("Shift+Enter → 不提交（保留换行能力）", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "第一行" },
    });
    fireEvent.keyDown(screen.getByTestId("quick-add-input"), {
      key: "Enter",
      shiftKey: true,
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(mockCall).not.toHaveBeenCalledWith("task_create", expect.anything());
    expect(mockCall).not.toHaveBeenCalledWith("quick_add_hide", expect.anything());
  });

  it("AI 按钮 → 调 ai_extract_task → 自动创建 + 关闭", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "明天下午 3 点开项目复盘会" },
    });
    fireEvent.click(screen.getByTestId("quick-add-ai-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "ai_extract_task",
        expect.objectContaining({
          input: expect.objectContaining({
            text: "明天下午 3 点开项目复盘会",
          }),
        })
      );
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("quick_add_hide");
    });
  });

  it("AI 失败 → toast 错误 + 用原文作标题 + description 也用原文", async () => {
    const errorSpy = vi.spyOn(toast, "error").mockImplementation(() => "");
    mockCall.mockImplementation(async (cmd: string) => {
      if (cmd === "ai_extract_task") throw new Error("AI 服务不可用");
      return null;
    });
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "原文兜底测试" },
    });
    fireEvent.click(screen.getByTestId("quick-add-ai-btn"));
    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("AI 解析失败"));
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "task_create",
        expect.objectContaining({
          input: expect.objectContaining({
            title: "原文兜底测试",
            description: "原文兜底测试",
          }),
        })
      );
    });
  });

  it("AI 按钮 + 输入框为空 → toast 错误，不创建", async () => {
    const errorSpy = vi.spyOn(toast, "error").mockImplementation(() => "");
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-ai-btn"));
    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith("请先输入任务内容");
    });
    expect(mockCall).not.toHaveBeenCalledWith("ai_extract_task", expect.anything());
  });

  it("task_create 失败时弹出 toast，不关窗口", async () => {
    const errorSpy = vi.spyOn(toast, "error").mockImplementation(() => "");
    mockCall.mockImplementation(async (cmd: string) => {
      if (cmd === "task_create") throw new Error("数据库写入失败");
      return null;
    });
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "测试任务" },
    });
    fireEvent.keyDown(screen.getByTestId("quick-add-input"), { key: "Enter" });
    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("任务创建失败"));
    });
    expect(mockCall).not.toHaveBeenCalledWith("quick_add_hide");
  });

  it("unmount 时移除 quick-add-window class", async () => {
    const { unmount } = renderWithProviders();
    await waitFor(() => {
      expect(document.documentElement.classList.contains("quick-add-window")).toBe(true);
    });
    unmount();
    expect(document.documentElement.classList.contains("quick-add-window")).toBe(false);
    expect(document.body.classList.contains("quick-add-window")).toBe(false);
  });
});
