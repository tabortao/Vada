/**
 * QuickAddWindow 组件测试（v2.7.14 / T-1100 第十三次迭代）
 *
 * v2.7.14 关键变更：
 * - **修复二级标签被错误创建为一级标签的 bug**（v2.7.12 残留）
 * - v2.7.12 把 `parentTag`（name）误当作 `parentId`（ID）传给 `findOrCreateTag`
 *   → 二级标签找不到现有记录 → 被创建为新的孤立一级标签
 * - v2.7.14 修复：提取 `resolveParentId(tagName, parentTagName)` 辅助函数
 *   - 优先用 `selectedTagRef.current.parent_id`（弹窗选二级标签时已经是 ID）
 *   - 兜底用 `parseHashInput` 返回的 parentTag（name）→ 在 tags 数组查 ID
 *
 * v2.7.13 关键变更：
 * - **# 标签弹窗 placement="static"**：弹窗作为 flex 子项参与布局，**不再 absolute 定位**
 * - 弹窗完整可见，不被 Tauri 窗口底边裁剪
 *
 * v2.7.12 关键变更（保留测试）：
 * - **# 标签弹窗与主窗口 TaskInputBar 一致**（5 项行为对齐）
 *
 * v2.7.9 关键变更：
 * - **打开窗口自动 focus 输入框**（Alt+F 唤起后光标已在输入框）
 * - **优先级图标改 Flag**（与主窗口 TaskItem 一致），默认 P2 中
 * - **输入框美化**：取消底纹（bg-transparent）+ 取消范围线（border-0）+ 中文字体 15px
 * - **底部按钮放大**：h-7 w-7 → h-9 w-9，图标 h-3.5 → h-5
 * - **添加按钮放大**：h-7 text-xs px-3 → h-9 text-sm px-4
 * - **icon-row gap**：0.5 → 1
 * - **Picker 移除「未指定」按钮**：priority 永远有值（默认 2=P2 中）
 *
 * v2.7.8 关键变更（保留测试）：
 * - **标签 picker 改树形 + 点击即确定**
 * - **AI 按钮改为 quick_add_ai_process（立即关闭+后台处理）**
 *
 * v2.7.7 关键变更（保留测试）：
 * - **彻底禁用 webview 滚动条**
 *
 * v2.7.6 关键变更（保留测试）：
 * - **picker 改为内联下拉**
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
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
  // v2.7.8：标签带 parent_id 字段（用于树形展示）
  useTags: () => ({
    data: [
      { id: "tag-1", name: "工作", color: "#5B5BD6", parent_id: null, sort_order: 0, pinned: 0, scope: "task" },
      { id: "tag-1a", name: "会议", color: "#818CF8", parent_id: "tag-1", sort_order: 0, pinned: 0, scope: "task" },
      { id: "tag-1b", name: "文档", color: "#A78BFA", parent_id: "tag-1", sort_order: 1, pinned: 0, scope: "task" },
      { id: "tag-2", name: "生活", color: "#F59E0B", parent_id: null, sort_order: 1, pinned: 0, scope: "task" },
      { id: "tag-2a", name: "购物", color: "#FBBF24", parent_id: "tag-2", sort_order: 0, pinned: 0, scope: "task" },
    ],
  }),
  // v2.7.12：新增 useCreateTag mock（# 解析时自动创建标签用）
  useCreateTag: () => ({
    mutateAsync: vi.fn(async (input: any) => ({
      id: `tag-new-${Date.now()}`,
      name: input?.name ?? "新标签",
      color: input?.color ?? "#A7D8F0",
      parent_id: input?.parent_id ?? null,
      sort_order: 0,
      pinned: 0,
      scope: input?.scope ?? "task",
    })),
  }),
  // v2.7.12：保留 useTagTree 兼容（QuickAddWindow 未使用）
  useTagTree: () => ({ data: [] }),
  // v2.7.12：保留其他 mutation 桩（避免 React 报错）
  useUpdateTag: () => ({ mutateAsync: vi.fn() }),
  useDeleteTag: () => ({ mutateAsync: vi.fn() }),
  useReorderTags: () => ({ mutateAsync: vi.fn() }),
  useSetTagPinned: () => ({ mutateAsync: vi.fn() }),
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

describe("QuickAddWindow (v2.7.8)", () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockCall.mockImplementation(async (cmd: string) => {
      if (cmd === "task_create") {
        return {
          id: "task-1",
          title: "买菜",
          description: null,
          priority: 2,
          status: "short_term",
          due_date: null,
          started_at: null,
          completed_at: null,
          estimated_minutes: null,
          actual_minutes: 0,
          is_favorite: false,
          inbox: true,
          project_id: null,
          created_at: "2026-07-18T00:00:00.000Z",
          updated_at: "2026-07-18T00:00:00.000Z",
          tag_ids: [],
        };
      }
      // v2.7.8：quick_add_ai_process 立即返回
      if (cmd === "quick_add_ai_process") {
        return { task_id: "task-1", ai_dispatched: true };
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

  // =====================================================================
  // 基础渲染测试（v2.7.7 保留）
  // =====================================================================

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

  it("textarea 默认 min-h-[72px]（v2.7.9：60 → 72，配合中文字体 15px）", async () => {
    const { container } = renderWithProviders();
    const input = container.querySelector(
      '[data-testid="quick-add-input"]'
    ) as HTMLTextAreaElement;
    expect(input).toBeTruthy();
    expect(input.className).toContain("min-h-[72px]");
    expect(input.getAttribute("rows")).toBe("2");
  });

  it("v2.7.9：textarea 美化（透明底 + 无边框 + 中文字体 15px）", async () => {
    const { container } = renderWithProviders();
    const input = container.querySelector(
      '[data-testid="quick-add-input"]'
    ) as HTMLTextAreaElement;
    expect(input).toBeTruthy();
    // 取消底纹
    expect(input.className).toContain("bg-transparent");
    expect(input.className).not.toContain("bg-background");
    // 取消范围线
    expect(input.className).toContain("border-0");
    expect(input.className).not.toContain("border-input");
    // focus 时无 ring
    expect(input.className).toContain("focus:ring-0");
    // 中文字体 15px
    expect(input.className).toContain("text-[15px]");
    // 不再用 text-sm
    // 注：text-sm 也包含在 text-[15px] 优先级中不直接比较，单独断言尺寸
  });

  it("v2.7.9：挂载后 input 自动 focus（Alt+F 唤起后光标已在输入框）", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    // 等待 rAF + setTimeout(50) 完成
    await new Promise((r) => setTimeout(r, 100));
    const input = screen.getByTestId("quick-add-input") as HTMLTextAreaElement;
    // jsdom 中 focused 元素即为 document.activeElement
    expect(document.activeElement).toBe(input);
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
    // v2.7.9：默认 P2 中（不再是「选择优先级」）
    expect(priorityBtn.getAttribute("title")).toBe("P2 中");
    expect(priorityBtn.getAttribute("aria-label")).toBe("P2 中");
  });

  it("v2.7.9：默认 priority = P2 中（data-selected=true）", async () => {
    const { container } = renderWithProviders();
    const priorityBtn = container.querySelector(
      '[data-testid="quick-add-priority-btn"]'
    ) as HTMLElement;
    // v2.7.9：priority 永远有值，data-selected 永远为 true
    expect(priorityBtn.getAttribute("data-selected")).toBe("true");
  });

  it("未选中时按钮有 data-selected=\"false\"（v2.7.9：priority 默认 true）", async () => {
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
    // v2.7.9：priority 永远有值（默认 2=P2 中），data-selected 永远为 true
    expect(priorityBtn.getAttribute("data-selected")).toBe("true");
  });

  it("卡片有 shadow-sm（v2.7.6 新增的微阴影）", async () => {
    const { container } = renderWithProviders();
    const card = container.querySelector('[data-testid="quick-add-card"]') as HTMLElement;
    expect(card).toBeTruthy();
    expect(card.className).toContain("shadow-sm");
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
    expect(input.className).not.toContain("scrollbar-thin");
    expect(input.className).toContain("overflow-hidden");
  });

  it("v2.7.7：card 内边距收紧（p-3.5 → p-3）", async () => {
    const { container } = renderWithProviders();
    const card = container.querySelector('[data-testid="quick-add-card"]') as HTMLElement;
    expect(card).toBeTruthy();
    expect(card.className).toContain("p-3");
    expect(card.className).not.toContain("p-3.5");
  });

  it("v2.7.9：icon-row 间距从 gap-0.5 改为 gap-1（按钮放大后更宽松）", async () => {
    const { container } = renderWithProviders();
    const iconRow = container.querySelector(
      '[data-testid="quick-add-icon-row"]'
    ) as HTMLElement;
    expect(iconRow).toBeTruthy();
    expect(iconRow.className).toContain("gap-1");
  });

  it("v2.7.9：底部按钮统一放大到 h-9 w-9（icon 按钮）+ h-9（添加按钮）", async () => {
    const { container } = renderWithProviders();
    const projectBtn = container.querySelector(
      '[data-testid="quick-add-project-btn"]'
    ) as HTMLElement;
    const tagBtn = container.querySelector('[data-testid="quick-add-tag-btn"]') as HTMLElement;
    const priorityBtn = container.querySelector(
      '[data-testid="quick-add-priority-btn"]'
    ) as HTMLElement;
    const aiBtn = container.querySelector('[data-testid="quick-add-ai-btn"]') as HTMLElement;
    const submitBtn = container.querySelector(
      '[data-testid="quick-add-submit-btn"]'
    ) as HTMLElement;
    // 4 个 icon 按钮统一 h-9 w-9
    expect(projectBtn.className).toContain("h-9");
    expect(projectBtn.className).toContain("w-9");
    expect(tagBtn.className).toContain("h-9");
    expect(tagBtn.className).toContain("w-9");
    expect(priorityBtn.className).toContain("h-9");
    expect(priorityBtn.className).toContain("w-9");
    expect(aiBtn.className).toContain("h-9");
    expect(aiBtn.className).toContain("w-9");
    // 添加按钮 h-9 + text-sm + px-4
    expect(submitBtn.className).toContain("h-9");
    expect(submitBtn.className).toContain("text-sm");
    expect(submitBtn.className).toContain("px-4");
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
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeTruthy();
    });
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
    expect(container.querySelector('[data-testid="quick-add-picker-inline-inbox"]')).toBeTruthy();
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
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    const projectBtn = container.querySelector(
      '[data-testid="quick-add-project-btn"]'
    ) as HTMLElement;
    expect(projectBtn.getAttribute("data-selected")).toBe("true");
    expect(projectBtn.getAttribute("title")).toBe("海绵城市项目");
  });

  it("v2.7.6：点优先级图标 → 展开优先级下拉（v2.7.9：移除「未指定」按钮）", async () => {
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
    // v2.7.9：4 个优先级项（P0/P1/P2/P3）
    for (let i = 0; i < 4; i++) {
      expect(container.querySelector(`[data-testid="quick-add-picker-inline-priority-${i}"]`)).toBeTruthy();
    }
    // v2.7.9：「未指定」按钮已移除（priority 永远有值）
    expect(container.querySelector('[data-testid="quick-add-picker-inline-priority-clear"]')).toBeFalsy();
  });

  it("v2.7.9：picker 默认选中 P2 中", async () => {
    const { container } = renderWithProviders();
    fireEvent.click(screen.getByTestId("quick-add-priority-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-priority-2"]')).toBeTruthy();
    });
    // P2 项有 bg-secondary 高亮
    const p2Btn = container.querySelector(
      '[data-testid="quick-add-picker-inline-priority-2"]'
    ) as HTMLElement;
    // 用 split 分词精确判断（避免 hover:bg-secondary 误匹配）
    const p2Classes = p2Btn.className.split(/\s+/);
    expect(p2Classes).toContain("bg-secondary");
    // 其他 3 项不高亮
    const p0Btn = container.querySelector(
      '[data-testid="quick-add-picker-inline-priority-0"]'
    ) as HTMLElement;
    const p0Classes = p0Btn.className.split(/\s+/);
    expect(p0Classes).not.toContain("bg-secondary");
  });

  it("v2.7.9：picker 顺序 P0 紧急 → P1 高 → P2 中 → P3 低（与主窗口一致）", async () => {
    const { container } = renderWithProviders();
    fireEvent.click(screen.getByTestId("quick-add-priority-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-priority-0"]')).toBeTruthy();
    });
    // 验证 4 项的文本（顺序）
    const list = container.querySelector('[data-testid="quick-add-picker-inline-card"]');
    const items = list?.querySelectorAll('[data-testid^="quick-add-picker-inline-priority-"]');
    expect(items?.length).toBe(4);
    expect(items?.[0]?.textContent).toContain("P0 紧急");
    expect(items?.[1]?.textContent).toContain("P1 高");
    expect(items?.[2]?.textContent).toContain("P2 中");
    expect(items?.[3]?.textContent).toContain("P3 低");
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
    fireEvent.click(btn);
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeTruthy();
    });
    fireEvent.click(btn);
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
  });

  // =====================================================================
  // v2.7.8 关键变更：标签 picker 改树形 + 点击即确定
  // =====================================================================

  it("v2.7.8 关键变更：标签 picker 改树形（一级 + 缩进二级）", async () => {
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
    // 一级标签「工作」「生活」可见
    expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-2"]')).toBeTruthy();
    // 二级标签「会议」「文档」「购物」也可见（在 picker 内）
    expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1a"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1b"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-2a"]')).toBeTruthy();
  });

  it("v2.7.8 关键变更：点击一级标签 → 立即选中并关闭下拉（无确定按钮）", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-tag-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-tag-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1"]')).toBeTruthy();
    });
    fireEvent.click(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1"]')!);
    // v2.7.8：点击即关闭（不需要"确定"按钮）
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    // 标签按钮状态更新
    const tagBtn = container.querySelector(
      '[data-testid="quick-add-tag-btn"]'
    ) as HTMLElement;
    expect(tagBtn.getAttribute("data-selected")).toBe("true");
    expect(tagBtn.getAttribute("title")).toBe("工作");
  });

  it("v2.7.8 关键变更：点击二级标签 → 立即选中并关闭下拉", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-tag-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-tag-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1a"]')).toBeTruthy();
    });
    fireEvent.click(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1a"]')!);
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    const tagBtn = container.querySelector(
      '[data-testid="quick-add-tag-btn"]'
    ) as HTMLElement;
    expect(tagBtn.getAttribute("title")).toBe("会议");
  });

  it("v2.7.8 关键变更：标签 picker 移除「清空」「确定」按钮", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-tag-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-tag-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeTruthy();
    });
    // v2.7.8：清空/确定按钮已移除
    expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-clear"]')).toBeFalsy();
    expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-confirm"]')).toBeFalsy();
  });

  it("v2.7.8 关键变更：再次点击已选标签 → 取消选中（toggle）", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-tag-btn")).toBeInTheDocument();
    });
    // 第一次选中
    fireEvent.click(screen.getByTestId("quick-add-tag-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1"]')).toBeTruthy();
    });
    fireEvent.click(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1"]')!);
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    // 再次打开
    fireEvent.click(screen.getByTestId("quick-add-tag-btn"));
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1"]')).toBeTruthy();
    });
    // 再次点击同一项 → 取消
    fireEvent.click(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1"]')!);
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    const tagBtn = container.querySelector(
      '[data-testid="quick-add-tag-btn"]'
    ) as HTMLElement;
    expect(tagBtn.getAttribute("data-selected")).toBe("false");
  });

  it("v2.7.8 关键变更：标签搜索同时匹配一级和二级", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-tag-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("quick-add-tag-btn"));
    await waitFor(() => {
      const search = container.querySelector(
        '[data-testid="quick-add-picker-inline-search"]'
      ) as HTMLInputElement;
      expect(search).toBeTruthy();
    });
    // 搜索「会」应只显示一级「工作」+ 二级「会议」（生活被过滤）
    const search = container.querySelector(
      '[data-testid="quick-add-picker-inline-search"]'
    ) as HTMLInputElement;
    fireEvent.change(search, { target: { value: "会" } });
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1"]')).toBeTruthy();
      expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1a"]')).toBeTruthy();
      // 一级「生活」被过滤（无任何子匹配）
      expect(container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-2"]')).toBeFalsy();
    });
  });

  // =====================================================================
  // 任务提交相关测试
  // =====================================================================

  it("v2.25.0：Enter 提交时 description=null（用户无描述时不复制 title）", async () => {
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
            // v2.25.0：bug 修复，description 一律 null（避免与 title 重复）
            description: null,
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
            // v2.25.0：bug 修复，description 一律 null
            description: null,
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

  // =====================================================================
  // v2.7.8 关键变更：AI 按钮改为 quick_add_ai_process（立即关闭+后台处理）
  // =====================================================================

  it("v2.7.8 关键变更：AI 按钮调 quick_add_ai_process（非 ai_extract_task）+ 立即关闭", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "明天下午 3 点开项目复盘会" },
    });
    fireEvent.click(screen.getByTestId("quick-add-ai-btn"));
    // v2.7.8：调新命令 quick_add_ai_process 而非 ai_extract_task
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "quick_add_ai_process",
        expect.objectContaining({
          input: expect.objectContaining({
            text: "明天下午 3 点开项目复盘会",
          }),
        })
      );
    });
    // v2.7.8：AI 响应立即返回后立即关闭窗口（不等待 AI 解析）
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("quick_add_hide");
    });
    // 关键：不再调旧的 ai_extract_task 同步命令
    expect(mockCall).not.toHaveBeenCalledWith("ai_extract_task", expect.anything());
  });

  it("v2.7.8 关键变更：AI 按钮传入项目/优先级/标签", async () => {
    const { container } = renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    // 选择项目
    fireEvent.click(screen.getByTestId("quick-add-project-btn"));
    await waitFor(() => {
      expect(
        container.querySelector('[data-testid="quick-add-picker-inline-project-proj-1"]')
      ).toBeTruthy();
    });
    fireEvent.click(
      container.querySelector('[data-testid="quick-add-picker-inline-project-proj-1"]')!
    );
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    // 选择优先级
    fireEvent.click(screen.getByTestId("quick-add-priority-btn"));
    await waitFor(() => {
      expect(
        container.querySelector('[data-testid="quick-add-picker-inline-priority-0"]')
      ).toBeTruthy();
    });
    fireEvent.click(
      container.querySelector('[data-testid="quick-add-picker-inline-priority-0"]')!
    );
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    // 选择标签
    fireEvent.click(screen.getByTestId("quick-add-tag-btn"));
    await waitFor(() => {
      expect(
        container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1a"]')
      ).toBeTruthy();
    });
    fireEvent.click(
      container.querySelector('[data-testid="quick-add-picker-inline-tag-tag-1a"]')!
    );
    await waitFor(() => {
      expect(container.querySelector('[data-testid="quick-add-picker-inline"]')).toBeFalsy();
    });
    // 输入内容
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "AI 处理测试" },
    });
    // 点击 AI 按钮
    fireEvent.click(screen.getByTestId("quick-add-ai-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "quick_add_ai_process",
        expect.objectContaining({
          input: expect.objectContaining({
            text: "AI 处理测试",
            project_id: "proj-1",
            priority: 0,
            tag_ids: ["tag-1a"],
          }),
        })
      );
    });
  });

  it("v2.7.9 新增：默认 priority = 2（P2 中）传入 task_create", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "默认优先级测试" },
    });
    fireEvent.click(screen.getByTestId("quick-add-submit-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "task_create",
        expect.objectContaining({
          input: expect.objectContaining({
            title: "默认优先级测试",
            // v2.7.9：默认 P2 中（紫色），不再依赖 ?? 2 兜底
            priority: 2,
          }),
        })
      );
    });
  });

  it("v2.7.9 新增：默认 priority = 2 传入 quick_add_ai_process", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "AI 默认优先级测试" },
    });
    fireEvent.click(screen.getByTestId("quick-add-ai-btn"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "quick_add_ai_process",
        expect.objectContaining({
          input: expect.objectContaining({
            text: "AI 默认优先级测试",
            priority: 2,
          }),
        })
      );
    });
  });

  it("v2.7.8 关键变更：AI 处理失败 → toast 错误 + 窗口不关闭（用户可重试）", async () => {
    const errorSpy = vi.spyOn(toast, "error").mockImplementation(() => "");
    mockCall.mockImplementation(async (cmd: string) => {
      if (cmd === "quick_add_ai_process") throw new Error("后端服务不可用");
      return null;
    });
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("quick-add-input"), {
      target: { value: "AI 处理失败测试" },
    });
    fireEvent.click(screen.getByTestId("quick-add-ai-btn"));
    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("AI 处理失败"));
    });
    // 关键：失败时窗口不关闭
    expect(mockCall).not.toHaveBeenCalledWith("quick_add_hide", expect.anything());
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
    expect(mockCall).not.toHaveBeenCalledWith("quick_add_ai_process", expect.anything());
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

  /**
   * v2.7.10 / T-B：AI 智能解析图标为黄色
   *
   * 根因：v2.7.0 ~ v2.7.9 AI 按钮的 Sparkles/Loader2 图标无颜色样式（默认灰），
   *       与"AI 操作"语义不醒目。
   * 修复：Sparkles 与 Loader2 都加 `text-yellow-500`（保持一致）。
   * 验证：AI 按钮内的 svg 元素包含 `text-yellow-500` class。
   */
  it("v2.7.10：AI 智能解析按钮图标为黄色（text-yellow-500）", async () => {
    renderWithProviders();
    await waitFor(() => {
      expect(screen.getByTestId("quick-add-input")).toBeInTheDocument();
    });
    const aiBtn = screen.getByTestId("quick-add-ai-btn");
    // 静态状态：Sparkles svg 包含 text-yellow-500
    const svg = aiBtn.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveClass("text-yellow-500");
  });
});

// =====================================================================
// v2.7.12 关键变更：# 选择标签与主窗口 TaskInputBar 完全一致
// =====================================================================

/**
 * v2.7.12：复用主窗口 TagSuggestPopover（与 TaskInputBar 一致）
 *
 * 用户反馈："快捷录入页面输入 # 选择标签的功能需要和项目任务台页面新建任务框中输入 # 效果一致，
 *          弹出的标签选择页面，不能被遮挡。"
 *
 * 覆盖场景：
 * 1. 输入 `#` → 弹窗出现（`data-testid="tag-suggest-popover"`）
 * 2. 输入 `#工作` → 弹窗筛选出"工作"及其子标签
 * 3. 点击弹窗内二级标签"会议" → input 末尾追加 `#会议 `（含尾随空格）
 * 4. 提交 `#工作 写周报` → 调 task_create，title="写周报"，tag_ids=["tag-1"]
 * 5. 弹窗打开时按 ESC → 弹窗关闭，textarea 内容保留
 */
describe("QuickAddWindow v2.7.12：# 标签弹窗（与主窗口 TaskInputBar 一致）", () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockCall.mockImplementation(async (cmd: string, args?: any) => {
      if (cmd === "task_create") {
        return {
          id: "task-1",
          title: args?.input?.title ?? "test",
          description: args?.input?.description ?? null,
          priority: 2,
          status: "short_term",
          due_date: args?.input?.due_date ?? null,
          started_at: null,
          completed_at: null,
          estimated_minutes: null,
          actual_minutes: 0,
          is_favorite: false,
          inbox: args?.input?.project_id == null,
          project_id: args?.input?.project_id ?? null,
          created_at: "2026-07-18T00:00:00.000Z",
          updated_at: "2026-07-18T00:00:00.000Z",
          tag_ids: args?.input?.tag_ids ?? [],
        };
      }
      if (cmd === "tag_create") {
        // v2.7.12：模拟创建一级标签（"#新标签" 提交时调用）
        return {
          id: "tag-new",
          name: args?.input?.name ?? "新标签",
          color: args?.input?.color ?? "#A7D8F0",
          parent_id: args?.input?.parent_id ?? null,
          sort_order: 0,
          pinned: 0,
          scope: args?.input?.scope ?? "task",
        };
      }
      if (cmd === "quick_add_ai_process") return { task_id: "task-1", ai_dispatched: true };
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

  it("v2.7.12 T-1：输入 # 触发 TagSuggestPopover 弹窗", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // 初始：无弹窗
    expect(document.querySelector('[data-testid="tag-suggest-popover"]')).toBeNull();
    // 输入 #
    fireEvent.change(input, { target: { value: "#" } });
    await waitFor(() => {
      expect(document.querySelector('[data-testid="tag-suggest-popover"]')).toBeInTheDocument();
    });
  });

  it("v2.7.12 T-2：输入 #会议 → 弹窗筛选显示「会议」二级 + 补回父级「工作」", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // v2.7.12 关键：搜索二级标签名"会议"时 → 自动补回父级"工作"（v2.6.24 第八次重构行为）
    fireEvent.change(input, { target: { value: "#会议" } });
    // 弹窗出现
    const popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    );
    expect(popover).toBeInTheDocument();
    // 二级「会议」可见（直接匹配 name 含"会议"）
    expect(within(popover as HTMLElement).getByTestId("tag-suggest-item-tag-1a")).toBeInTheDocument();
    // 父级「工作」被补回（虽然 name 不含"会议"，但 child 匹配其 parent_id）
    expect(within(popover as HTMLElement).getByTestId("tag-suggest-item-tag-1")).toBeInTheDocument();
    // 不匹配的"生活"不应出现
    expect(within(popover as HTMLElement).queryByTestId("tag-suggest-item-tag-2")).toBeNull();
  });

  it("v2.7.12 T-3：点击弹窗内「会议」二级标签 → input 末尾追加 #会议 （含空格）", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // 先输入「写周报 」（含末尾空格），再输入 # → 触发弹窗
    fireEvent.change(input, { target: { value: "写周报 #" } });
    const popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    );
    // 点击「会议」二级标签
    const meetingItem = within(popover as HTMLElement).getByTestId("tag-suggest-item-tag-1a");
    fireEvent.click(meetingItem);
    // 弹窗关闭
    await waitFor(() => {
      expect(document.querySelector('[data-testid="tag-suggest-popover"]')).toBeNull();
    });
    // input 末尾追加 #会议 （含尾随空格）
    expect(input.value).toBe("写周报 #会议 ");
  });

  it("v2.7.12 T-4：提交 #工作 写周报 → task_create 带 tag_ids=[工作.id]，title=写周报", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // 先输入 # → 弹窗
    fireEvent.change(input, { target: { value: "#工作" } });
    await waitFor(() => {
      expect(document.querySelector('[data-testid="tag-suggest-popover"]')).toBeInTheDocument();
    });
    // 点击「工作」一级标签 → input = "#工作 "
    fireEvent.click(document.querySelector('[data-testid="tag-suggest-item-tag-1"]')!);
    // 继续输入" 写周报"
    fireEvent.change(input, { target: { value: "#工作 写周报" } });
    // Enter 提交
    fireEvent.keyDown(input, { key: "Enter" });
    // 验证 task_create 被调用
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "task_create",
        expect.objectContaining({
          input: expect.objectContaining({
            title: "写周报",
            // v2.25.0：bug 修复，description 一律 null（用户无显式描述时）
            description: null,
            // tag_ids 为已存在的"工作"标签 id
            tag_ids: ["tag-1"],
          }),
        }),
      );
    });
  });

  it("v2.7.12 T-5：弹窗打开时按 ESC → 弹窗关闭，textarea 内容保留", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "hello #" } });
    // 弹窗出现
    await waitFor(() => {
      expect(document.querySelector('[data-testid="tag-suggest-popover"]')).toBeInTheDocument();
    });
    // 按 ESC
    fireEvent.keyDown(input, { key: "Escape" });
    // 弹窗关闭
    await waitFor(() => {
      expect(document.querySelector('[data-testid="tag-suggest-popover"]')).toBeNull();
    });
    // textarea 内容保留
    expect(input.value).toBe("hello #");
  });
});

// =====================================================================
// v2.7.13 关键变更：# 弹窗 placement="static" 防止被窗口底边遮挡
// =====================================================================

/**
 * v2.7.13：弹窗 placement="static"（作为 flex 子项参与布局）
 *
 * 用户反馈："弹出的标签选择页面还是会被遮挡"
 * v2.7.12 现象：弹窗 absolute top-full → 溢出卡片下方 ~187px → 被 Tauri 窗口底边裁剪
 * v2.7.13 解决：弹窗 placement="static" → 作为 flex 子项 → 卡片自动撑高 → 窗口自适应
 *
 * 覆盖场景：
 * 1. 弹窗 data-placement="static"
 * 2. 弹窗没有 absolute 类（不是 absolute 定位）
 * 3. 弹窗有 w-full 类（占满父容器宽度）
 * 4. 弹窗作为 card 的直接子项（与 textarea 同级）
 */
describe("QuickAddWindow v2.7.13：# 弹窗 placement='static'（防遮挡）", () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockCall.mockImplementation(async (cmd: string) => {
      if (cmd === "task_create") {
        return {
          id: "task-1",
          title: "test",
          description: null,
          priority: 2,
          status: "short_term",
          due_date: null,
          started_at: null,
          completed_at: null,
          estimated_minutes: null,
          actual_minutes: 0,
          is_favorite: false,
          inbox: true,
          project_id: null,
          created_at: "2026-07-18T00:00:00.000Z",
          updated_at: "2026-07-18T00:00:00.000Z",
          tag_ids: [],
        };
      }
      if (cmd === "quick_add_ai_process") return { task_id: "task-1", ai_dispatched: true };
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

  it("v2.7.13 T-1：弹窗 data-placement='static'（不再 absolute 定位）", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "#" } });
    const popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    );
    // 关键断言：placement 属性为 "static"（v2.7.13 关键）
    expect(popover?.getAttribute("data-placement")).toBe("static");
  });

  it("v2.7.13 T-2：弹窗 className 不含 absolute（不脱离文档流）", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "#" } });
    const popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    ) as HTMLElement;
    const cls = popover.className.split(/\s+/);
    // 不含 absolute（v2.7.12 残留）
    expect(cls).not.toContain("absolute");
    expect(cls).not.toContain("top-full");
    // 含 w-full + relative（v2.7.13 新增）
    expect(cls).toContain("relative");
    expect(cls).toContain("w-full");
  });

  it("v2.7.13 T-3：弹窗与 textarea 同为 card 的 flex 子项（兄弟节点，v2.7.12 是嵌套在 relative wrapper 内）", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "#" } });
    const popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    ) as HTMLElement;
    const card = document.querySelector('[data-testid="quick-add-card"]') as HTMLElement;
    const textarea = screen.getByTestId("quick-add-input");
    // 弹窗与 textarea 都是 card 的直接子项（兄弟节点）
    expect(popover.parentElement).toBe(card);
    expect(textarea.parentElement).toBe(card);
    // 弹窗与 textarea 是兄弟（parent 相同）
    expect(popover.parentElement).toBe(textarea.parentElement);
  });

  it("v2.7.13 T-4：弹窗关闭后重新打开 → placement 保持 static", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // 第一次打开
    fireEvent.change(input, { target: { value: "#" } });
    let popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    );
    expect(popover?.getAttribute("data-placement")).toBe("static");
    // ESC 关闭
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => {
      expect(document.querySelector('[data-testid="tag-suggest-popover"]')).toBeNull();
    });
    // 再次打开
    fireEvent.change(input, { target: { value: "hello #" } });
    popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    );
    expect(popover?.getAttribute("data-placement")).toBe("static");
  });
});

// =====================================================================
// v2.7.14 关键变更：修复二级标签被错误创建为一级标签的 bug
// =====================================================================

/**
 * v2.7.14：resolveParentId 正确解析父标签 ID（不再用 name 当 ID）
 *
 * 用户反馈："选择二级标签创建任务后，会把二级标签创建为一个一级标签"
 *
 * v2.7.12 bug 链路：
 * 1. 用户在弹窗选中二级"会议"（parent_id = "tag-1"）
 * 2. `handleSelectTag` → `selectedTagRef.current = {name: "会议", parent_id: "tag-1"}`
 * 3. input = "#会议 任务名"
 * 4. submit 时 `parseHashInput` → `parentTag=null`（v2.6.26 取消 A/a 形式）
 * 5. 命中 ref → `parentTag = parent.name = "工作"`（name 而非 ID）
 * 6. `findOrCreateTag("会议", "工作")` —— 把 name 当 ID 传入
 * 7. 函数内 `tags.find(t => t.parent_id === "工作")` 找不到（真实 parent_id 是 "tag-1"）
 * 8. 创建新的孤立"会议"标签，parent_id="工作"（name 也不是有效 ID）
 *
 * v2.7.14 修复：resolveParentId 直接用 `selectedTagRef.current.parent_id`（已经是 ID）
 *
 * 覆盖场景：
 * 1. 选中二级"会议"提交 → task_create 带 tag_ids=["tag-1a"]（现有 child tag），不创建新标签
 * 2. 直接输入 "#工作 写周报" 提交（一级标签）→ tag_ids=["tag-1"]，parentId=null
 * 3. AI 提交流程也正确处理二级标签
 */
describe("QuickAddWindow v2.7.14：修复二级标签被误创建为一级标签", () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockCall.mockImplementation(async (cmd: string, args?: any) => {
      if (cmd === "task_create") {
        return {
          id: "task-1",
          title: args?.input?.title ?? "test",
          description: args?.input?.description ?? null,
          priority: args?.input?.priority ?? 2,
          status: "short_term",
          due_date: args?.input?.due_date ?? null,
          started_at: null,
          completed_at: null,
          estimated_minutes: null,
          actual_minutes: 0,
          is_favorite: false,
          inbox: args?.input?.project_id == null,
          project_id: args?.input?.project_id ?? null,
          created_at: "2026-07-19T00:00:00.000Z",
          updated_at: "2026-07-19T00:00:00.000Z",
          tag_ids: args?.input?.tag_ids ?? [],
        };
      }
      if (cmd === "tag_create") {
        // 记录创建调用：测试中可验证是否被错误地创建了新标签
        return {
          id: `tag-created-${Date.now()}`,
          name: args?.input?.name ?? "新标签",
          color: args?.input?.color ?? "#A7D8F0",
          parent_id: args?.input?.parent_id ?? null,
          sort_order: 0,
          pinned: 0,
          scope: args?.input?.scope ?? "task",
        };
      }
      if (cmd === "quick_add_ai_process") {
        return { task_id: "task-1", ai_dispatched: true };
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

  it("v2.7.14 T-1：选中二级「会议」提交 → 复用现有「会议」标签（tag-1a），不创建新标签", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // 1. 打开弹窗
    fireEvent.change(input, { target: { value: "#" } });
    const popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    );
    // 2. 点击二级"会议"标签
    const meetingItem = within(popover as HTMLElement).getByTestId("tag-suggest-item-tag-1a");
    fireEvent.click(meetingItem);
    // 3. input 末尾追加 "#会议 "
    await waitFor(() => {
      expect(input.value).toBe("#会议 ");
    });
    // 4. 输入任务标题
    fireEvent.change(input, { target: { value: "#会议 写周报" } });
    // 5. Enter 提交
    fireEvent.keyDown(input, { key: "Enter" });
    // 6. 关键断言：task_create 被调用，tag_ids = ["tag-1a"]（现有二级"会议"的 ID）
    // - 如果 v2.7.12 bug 存在，tag_ids 会是新建标签的 ID（mock 返回 "tag-new-..."）
    // - 修复后，tag_ids = ["tag-1a"] 证明复用了现有的二级标签
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "task_create",
        expect.objectContaining({
          input: expect.objectContaining({
            title: "写周报",
            // v2.25.0：bug 修复，description 一律 null
            description: null,
            tag_ids: ["tag-1a"], // 关键：用的是二级"会议"已有的 ID
          }),
        }),
      );
    });
  });

  it("v2.7.14 T-2：选中一级「工作」提交 → tag_ids=[tag-1]，parentId=null", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // 1. 打开弹窗
    fireEvent.change(input, { target: { value: "#" } });
    const popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    );
    // 2. 点击一级"工作"标签
    fireEvent.click(within(popover as HTMLElement).getByTestId("tag-suggest-item-tag-1"));
    // 3. input 末尾追加 "#工作 "
    await waitFor(() => {
      expect(input.value).toBe("#工作 ");
    });
    // 4. 输入任务标题
    fireEvent.change(input, { target: { value: "#工作 写周报" } });
    // 5. 提交
    fireEvent.keyDown(input, { key: "Enter" });
    // 6. task_create tag_ids = ["tag-1"]（一级"工作"）
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "task_create",
        expect.objectContaining({
          input: expect.objectContaining({
            title: "写周报",
            tag_ids: ["tag-1"],
          }),
        }),
      );
    });
  });

  it("v2.7.14 T-3：直接输入「#会议 写周报」提交（不通过弹窗）→ 创建新一级「会议」标签", async () => {
    // 用户场景：不通过弹窗，直接键入 #会议 写周报
    // - 这种情况 parseHashInput 给出 tagName="会议" parentTag=null
    // - selectedTagRef 为空（用户没通过弹窗选）
    // - resolveParentId 返回 null（视作一级标签）
    // - findOrCreateTag("会议", null) → 找不到现有"会议"（parent_id 是 "tag-1"）→ 创建新一级"会议"
    // - task_create 接收到的 tag_ids 是新创建的"会议"标签 ID（不是 tag-1a）
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // 1. 直接输入（不通过弹窗）
    fireEvent.change(input, { target: { value: "#会议 写周报" } });
    // 2. 提交
    fireEvent.keyDown(input, { key: "Enter" });
    // 3. task_create 被调用，tag_ids 是新创建的"会议"标签（不是现有的 tag-1a）
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "task_create",
        expect.objectContaining({
          input: expect.objectContaining({
            title: "写周报",
            // 关键：tag_ids 是新创建的标签 ID（useCreateTag mock 返回 id="tag-new-..."）
            // 不是现有的 "tag-1a"（v2.7.12 bug 情况下会变成新 ID 但 parent_id 错乱）
            tag_ids: expect.arrayContaining([
              expect.not.stringMatching(/^tag-1a$/),
            ]),
            // 且只有一个 tag
          }),
        }),
      );
    });
    // 4. 验证 tag_ids 长度是 1（不是 0，也不是 2）
    const taskCreateCall = mockCall.mock.calls.find(
      (call) => call[0] === "task_create",
    );
    const tagIds = (taskCreateCall?.[1] as any)?.input?.tag_ids as string[];
    expect(tagIds).toHaveLength(1);
    // 关键：tag ID 包含 "tag-new-" 前缀（mock 的 useCreateTag 返回的）
    expect(tagIds[0]).toMatch(/^tag-new-/);
  });

  it("v2.7.14 T-4：AI 流程选中二级「会议」提交 → 复用现有「会议」标签", async () => {
    renderWithProviders();
    const input = (await waitFor(() => screen.getByTestId("quick-add-input"))) as HTMLTextAreaElement;
    // 1. 打开弹窗，选二级"会议"
    fireEvent.change(input, { target: { value: "#" } });
    const popover = await waitFor(() =>
      document.querySelector('[data-testid="tag-suggest-popover"]'),
    );
    fireEvent.click(within(popover as HTMLElement).getByTestId("tag-suggest-item-tag-1a"));
    // 2. 输入任务标题
    fireEvent.change(input, { target: { value: "#会议 准备周会" } });
    // 3. 点击 AI 按钮（不通过 Enter 提交）
    fireEvent.click(screen.getByTestId("quick-add-ai-btn"));
    // 4. AI 流程调用 quick_add_ai_process，tag_ids 应为 ["tag-1a"]（现有二级标签的 ID）
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "quick_add_ai_process",
        expect.objectContaining({
          input: expect.objectContaining({
            text: "#会议 准备周会",
            tag_ids: ["tag-1a"], // 关键：二级"会议"已有的 ID
          }),
        }),
      );
    });
  });
});
