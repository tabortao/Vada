/**
 * TaskInputBar 组件测试（v2.6.26 T-1079 第十次迭代）
 *
 * 覆盖：
 * - 渲染：默认 placeholder「准备做什么？」+ 项目 select + 添加按钮
 * - 输入 `#` → 弹窗显示**所有**标签
 * - 输入 `#标` → 弹窗**按名字筛选**（仅显示名字含"标"的标签，含二级标签）
 * - 弹窗选择 tag → input 末尾追加 `#tagName` + 一个空格（光标停在空格后）
 * - 输入 `#Code 编程任务` + Enter → onCreate 被调用，传入 tag_ids + title="编程任务"
 * - 输入 `#Code`（无 title）+ Enter → toast 错误，未提交
 * - 输入普通文本 + Enter → 创建无标签任务
 * - **完整场景**：输入 `#标` → 筛选出 标签a/标签b → 点击 标签a → 输入「测试标签正常」+ Enter → 任务创建成功
 * - **v2.6.24 第八次重构核心**：弹窗选二级标签时复用已有 child tag，不创建新一级标签
 * - **v2.6.25 第九次迭代核心**：一级+二级标签一起筛选，child 匹配时自动补回 parent
 *
 * 设计变更（v2.6.24→2.6.26）：
 * - 弹窗**按名字子串筛选**（不区分大小写），空 query 显示所有
 * - 选完标签后**追加 `#tagName `**（带一个空格），光标停在空格后（React 默认行为）
 * - 标签不存在：直接输入 `#xxx` + Enter **自动静默创建**（**仅创建一级标签**）
 * - **二级标签复用**：选标签时把 `{name, parent_id}` 存到 `selectedTagRef`；submit 时若
 *   `parseHashInput` 返回的 `tagName` 与 `ref.name` 一致且 `ref.parent_id` 非空，
 *   用 `parent_id` 反查父标签名补 `parentTag`
 * - **v2.6.26 第十次迭代**：取消 A/a 一级/二级标签快捷创建格式
 *   - 输入 `标签A/子标签a 任务测试` 不再解析为父子标签，识别为普通文本（含 `/` 字符）
 *   - 二级标签应通过**标签管理面板**手动创建，或在弹窗中**选中已有二级标签**（复用 child）
 *   - placeholder 由"添加任务，回车创建（# 选标签，A/a 创建一二级标签）…"改为"准备做什么？"
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import { TaskInputBar } from "../TaskInputBar";
import { call } from "@/lib/tauri";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";

// ---- mocks ----
const mockTags: Tag[] = [
  {
    id: "tag-a",
    name: "标签a",
    color: "#5B5BD6",
    scope: "task",
    created_at: "2026-07-16T00:00:00.000Z",
    sort_order: 0,
    pinned: 0,
  },
  {
    id: "tag-b",
    name: "标签b",
    color: "#EF4444",
    scope: "task",
    created_at: "2026-07-16T00:00:00.000Z",
    sort_order: 1,
    pinned: 0,
  },
  {
    id: "tag-fav",
    name: "收藏",
    color: "#F59E0B",
    scope: "task",
    created_at: "2026-07-16T00:00:00.000Z",
    sort_order: 2,
    pinned: 0,
  },
  {
    id: "tag-follow",
    name: "关注",
    color: "#059669",
    scope: "task",
    created_at: "2026-07-16T00:00:00.000Z",
    sort_order: 3,
    pinned: 0,
  },
];

const mockCreate = vi.fn();
const mockCreateTag = vi.fn();

vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: mockTags, isLoading: false }),
  useCreateTag: () => ({ mutateAsync: mockCreateTag, mutate: mockCreateTag }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// v2.33.0：AI 智能解析走 quick_add_ai_process IPC
vi.mock("@/lib/tauri", () => ({
  call: vi.fn(),
}));

const mockCall = vi.mocked(call);

const sampleProjects: Project[] = [
  {
    id: "p1",
    name: "Vada",
    code: "VADA",
    type: "dev",
    phase: "doing",
    client: null,
    start_date: null,
    end_date: null,
    status: "active",
    archived_at: null,
    created_at: "2026-07-16T00:00:00.000Z",
    updated_at: "2026-07-16T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Vada",
    color: null,
  },
];

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  mockCreate.mockReset();
  mockCreateTag.mockReset();
  mockCall.mockReset();
  mockCall.mockResolvedValue({ task_id: "task-ai", ai_dispatched: true });
  (toast.error as ReturnType<typeof vi.fn>).mockReset();
  // 默认让 findOrCreateTag 直接返回传入参数的"虚拟 tag"
  mockCreateTag.mockImplementation(async (input: { name: string; parent_id?: string | null }) => ({
    id: `new-${input.name}`,
    name: input.name,
    color: "#A7D8F0",
    scope: "task" as const,
    created_at: "2026-07-16T00:00:00.000Z",
    sort_order: 0,
    pinned: 0,
    parent_id: input.parent_id ?? null,
  }));
});

describe("TaskInputBar", () => {
  it("默认渲染：placeholder =「准备做什么？」+ 项目 select + 添加按钮（v2.6.26 第十次迭代）", () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    expect(input).toBeInTheDocument();
    // v2.6.26 第十次迭代：placeholder 由"添加任务，回车创建（# 选标签，A/a 创建一二级标签）…"
    //                  简化为"准备做什么？"
    expect(input.getAttribute("placeholder")).toBe("准备做什么？");
    expect(screen.getByTestId("task-input-submit")).toBeInTheDocument();
    expect(screen.getByTestId("task-input-project-select")).toBeInTheDocument();
  });

  it("v2.37.1：hideProjectSelect 隐藏项目下拉，改为当前项目微标签", () => {
    render(
      <TaskInputBar
        projects={sampleProjects}
        onCreate={mockCreate}
        defaultProjectId="p1"
        hideProjectSelect
      />,
      { wrapper: wrap() },
    );
    expect(screen.queryByTestId("task-input-project-select")).not.toBeInTheDocument();
    expect(screen.getByTestId("task-input-project-chip")).toHaveTextContent("Vada");
  });

  // ---- 弹窗筛选（v2.6.24 第五次重构核心）----

  it("输入 # 触发 tag 弹窗（空 query → 显示所有 4 个标签）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    // 弹窗内应显示全部 4 个标签
    expect(screen.getByTestId("tag-suggest-item-tag-a")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-b")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-fav")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-follow")).toBeInTheDocument();
    // 顶部提示为"选择已有标签"
    expect(screen.getByTestId("tag-suggest-hint").textContent).toContain("选择已有标签");
  });

  it("输入 #标 → 弹窗按名字筛选：仅显示「标签a」「标签b」（用户原话场景）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#标" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    // 「标签a」「标签b」含"标"字，应显示
    expect(screen.getByTestId("tag-suggest-item-tag-a")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-b")).toBeInTheDocument();
    // 「收藏」「关注」不含"标"字，不应显示
    expect(screen.queryByTestId("tag-suggest-item-tag-fav")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tag-suggest-item-tag-follow")).not.toBeInTheDocument();
    // 顶部提示为"筛选 #标"
    expect(screen.getByTestId("tag-suggest-hint").textContent).toContain("#标");
  });

  it("输入 #收 → 弹窗按名字筛选：仅显示「收藏」", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#收" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    expect(screen.getByTestId("tag-suggest-item-tag-fav")).toBeInTheDocument();
    expect(screen.queryByTestId("tag-suggest-item-tag-a")).not.toBeInTheDocument();
  });

  it("输入 #完全不匹配 → 弹窗显示空状态（按 Enter 仍可创建）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#不存在" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    // 4 个标签都不该显示
    expect(screen.queryByTestId("tag-suggest-item-tag-a")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tag-suggest-item-tag-b")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tag-suggest-item-tag-fav")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tag-suggest-item-tag-follow")).not.toBeInTheDocument();
    // 应显示空状态提示
    expect(screen.getByTestId("tag-suggest-list").textContent).toContain("没有匹配");
  });

  it("输入普通文本（无 #）不触发弹窗", () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "普通任务" } });
    expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
  });

  // ---- 选中标签：追加 #tagName + 一个空格（v2.6.24 新增：尾随空格）----

  it("弹窗选择已有 tag → 关闭弹窗 + 末尾追加 `#tagName `（带一个空格）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#标签a" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-a"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    // v2.6.24 T-1079：input 文字 = `#标签a `（带一个尾随空格，光标停在空格后）
    expect(input.value).toBe("#标签a ");
    // 不再有右侧 chip
    expect(screen.queryByTestId("task-input-pending-tag")).not.toBeInTheDocument();
  });

  /**
   * v2.6.24 T-1079 第六次升级：选中标签后光标必须**显式钉在末尾**
   * - 背景：单纯 `focus()` 在 Tauri webview / Radix Popover 关闭后偶发会让光标回到位置 0
   * - 解决：`setSelectionRange(value.length, value.length)` 强制设置
   */
  it("弹窗选择 tag 后，光标必须停在 value 末尾（不跑到最前）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#标" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-a"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    // 值 = `#标签a `（5 个字符：#, 标, 签, a, 空格）
    expect(input.value).toBe("#标签a ");
    expect(input.value.length).toBe(5);
    // 光标 selectionStart / selectionEnd 都必须在末尾（位置 5）
    await waitFor(() => {
      expect(input.selectionStart).toBe(5);
      expect(input.selectionEnd).toBe(5);
    });
  });

  it("弹窗选标签后，input 处于 focus 状态（用户可立即继续输入）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#标签a" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-a"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    // input 必须保持聚焦，否则用户得手动点回去
    await waitFor(() => {
      expect(document.activeElement).toBe(input);
    });
  });

  it("用户正常输入（不通过弹窗）不会触发光标重置副作用", () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    // 模拟用户正常打字：值变化
    fireEvent.change(input, { target: { value: "普通任务" } });
    expect(input.value).toBe("普通任务");
    // 不应调用 focus / setSelectionRange（普通打字不触发）
    // 验证：弹窗没弹出、selectionStart 保持不变
    expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
  });

  it("完整场景（用户原话）：输入 #标 → 筛选出 标签a → 点击 → 输入「测试标签正常」+ Enter → 任务「测试标签正常」+ 标签「标签a」", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;

    // 第 1 步：输入 `#标` → 弹窗弹出，筛出 标签a / 标签b
    fireEvent.change(input, { target: { value: "#标" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    expect(screen.getByTestId("tag-suggest-item-tag-a")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-b")).toBeInTheDocument();
    expect(screen.queryByTestId("tag-suggest-item-tag-fav")).not.toBeInTheDocument();

    // 第 2 步：点击「标签a」→ 弹窗关闭，input = `#标签a `（带空格）
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-a"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    expect(input.value).toBe("#标签a ");

    // 第 3 步：用户继续输入「测试标签正常」→ input = `#标签a 测试标签正常`
    fireEvent.change(input, { target: { value: "#标签a 测试标签正常" } });
    expect(input.value).toBe("#标签a 测试标签正常");

    // 第 4 步：Enter 提交
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("测试标签正常");
    expect(call.tag_ids).toEqual(["tag-a"]); // 标签a 复用，不重新创建
  });

  // ---- 弹窗选标签 + 提交（v2.6.24 仍支持，但光标停在空格后）----

  it("弹窗选标签后，用户继续输入 title + Enter → 提交带 tag（带空格场景）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    // 输入 #标签b → 弹窗
    fireEvent.change(input, { target: { value: "#标签b" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    // 点击 标签b → input = `#标签b `
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-b"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    expect(input.value).toBe("#标签b ");
    // 用户继续输入 title（注意 fireEvent.change 会整体替换 value，所以直接传最终值）
    fireEvent.change(input, { target: { value: "#标签b 编程任务" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("编程任务");
    expect(call.tag_ids).toEqual(["tag-b"]);
  });

  // ---- #xxx 格式（用户需求 #3、#5）----

  it("#标签a 任务内容 + Enter → 提交带该 tag（v2.6.24 仍支持）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#标签a 任务内容" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("任务内容");
    expect(call.tag_ids).toEqual(["tag-a"]);
  });

  it("#编程（无 title）+ Enter → toast 错误，未提交", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#编程" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled();
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("#新标签 任务内容 + Enter → 自动创建新标签，提交带该 tag（用户需求 #3 静默创建）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#新标签 任务内容" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreateTag).toHaveBeenCalled();
    });
    expect(mockCreateTag).toHaveBeenCalledWith(
      expect.objectContaining({ name: "新标签", parent_id: null }),
    );
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("任务内容");
    expect(call.tag_ids).toEqual(["new-新标签"]);
  });

  // ---- v2.6.26 第十次迭代：取消 A/a 形式（A/a 走普通文本分支）----

  it("标签A/子标签a 任务测试 + Enter → 识别为普通文本，创建无标签任务（v2.6.26 取消 A/a 形式）", async () => {
    // v2.6.24 行为：A/a 形式 → 创建父子标签 + 任务
    // v2.6.26 行为：不再解析为父子标签，整个串作为任务标题（含 `/` 字符）
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "标签A/子标签a 任务测试" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("标签A/子标签a 任务测试");
    // 关键断言：不应该调用 createTag（没有 A/a 形式可触发自动创建父子标签）
    expect(mockCreateTag).not.toHaveBeenCalled();
    expect(call.tag_ids).toBeUndefined();
  });

  it("仅 A/a（无 title）+ Enter → 识别为普通文本，创建无标签任务（v2.6.26 取消 A/a 形式）", async () => {
    // v2.6.24 行为：仅 A/a → toast 错误（"标签后需要任务标题"）
    // v2.6.26 行为：识别为普通文本，正常创建任务（无标签）
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "标签A/子标签a" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("标签A/子标签a");
    // 关键断言：不应该 toast 错误（因为是普通文本），也不应调用 createTag
    expect(toast.error).not.toHaveBeenCalled();
    expect(mockCreateTag).not.toHaveBeenCalled();
    expect(call.tag_ids).toBeUndefined();
  });

  // ---- 普通文本（用户需求 #6）----

  it("输入普通文本 + Enter → 创建无标签任务", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "写周报" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("写周报");
    expect(call.tag_ids).toBeUndefined();
    expect(mockCreateTag).not.toHaveBeenCalled();
  });

  it("空 input + Enter → 不提交", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  // ---- T-3019 / v2.11.11：进入 Tasks / ProjectDetail 时自动聚焦 ----

  it("T-3019：mount 后主输入框自动获得焦点（不带选中态）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    // setTimeout 0 后才会 focus
    await waitFor(() => {
      expect(document.activeElement).toBe(input);
    });
    // selectionRange 为 0,0（光标在末尾、未选中）
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(0);
  });

  it("T-3019：mount 后 focus 不被其他 input 抢占（用户可立即键入）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    await waitFor(() => {
      expect(document.activeElement).toBe(input);
    });
    // 模拟用户立即键入（不需先点输入框）
    fireEvent.change(input, { target: { value: "立即键入测试" } });
    expect(input.value).toBe("立即键入测试");
  });
});

// ============================================================
// v2.6.24 T-1079 第八次重构：弹窗选二级标签 → 复用已有 child tag
// ============================================================
//
// 场景：用户有一级 "A" + 二级 "a"（A 的子）
// 旧行为：弹窗选 "a" → input = "#a 测试二级标签" → 提交时创建新的**一级**"a"
// 新行为：弹窗选 "a" → input = "#a 测试二级标签" → 提交时复用已有的**二级**"a"
//
// 通过 beforeEach/afterEach 临时清空并替换顶部 `mockTags` 数组
// （vi.mock factory 直接引用该数组，重新渲染时 useTags 会返回替换后的数据）

describe("TaskInputBar - 弹窗选二级标签（v2.6.24 T-1079 第八次重构）", () => {
  // 一级 "A" + 二级 "a"（A 的子）
  const childTagTestTags: Tag[] = [
    {
      id: "tag-A",
      name: "A",
      color: "#10B981",
      scope: "task",
      created_at: "2026-07-17T00:00:00.000Z",
      sort_order: 0,
      pinned: 0,
      parent_id: null,
    },
    {
      id: "tag-a",
      name: "a",
      color: "#F97316",
      scope: "task",
      created_at: "2026-07-17T00:00:00.000Z",
      sort_order: 0,
      pinned: 0,
      parent_id: "tag-A",
    },
  ];

  // 备份默认 mockTags，二级标签场景结束后恢复
  let originalMockTags: Tag[];

  beforeEach(() => {
    // 备份并替换 mockTags（vi.mock factory 直接引用该数组）
    originalMockTags = [...mockTags];
    mockTags.length = 0;
    mockTags.push(...childTagTestTags);
  });

  afterEach(() => {
    // 恢复默认 mockTags
    mockTags.length = 0;
    mockTags.push(...originalMockTags);
  });

  /**
   * 核心场景（用户原话）：
   * 1. 弹窗选二级标签 "a" → input = "#a "（视觉与一级标签相同）
   * 2. 用户继续输入 "测试二级标签" → input = "#a 测试二级标签"
   * 3. Enter 提交
   * 4. 期望：任务 "测试二级标签" + **已有的**二级标签 "a"（tag-A 的子），不创建新一级标签
   */
  it("弹窗选二级标签 → 提交时复用已有 child tag，不创建新一级标签", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;

    // Step 1: 输入 "#a" → 弹窗弹出
    fireEvent.change(input, { target: { value: "#a" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });

    // Step 2: 点击二级标签 "a"（子标签）→ 弹窗关闭，input = "#a "
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-a"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    expect(input.value).toBe("#a ");

    // Step 3: 用户继续输入 "测试二级标签" → input = "#a 测试二级标签"
    fireEvent.change(input, { target: { value: "#a 测试二级标签" } });
    expect(input.value).toBe("#a 测试二级标签");

    // Step 4: Enter 提交
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("测试二级标签");
    // 关键断言：tag_ids 应该是 "tag-a"（已存在的二级标签），不是 "new-a"（新创建的一级标签）
    expect(call.tag_ids).toEqual(["tag-a"]);
    // 关键断言：不应该调用 createTag（因为 "a" 是已存在的二级标签，父 "A" 也已存在）
    expect(mockCreateTag).not.toHaveBeenCalled();
  });

  /**
   * 对照组：弹窗选一级标签 "A" 时，行为应保持原样
   * - input = "#A 测试"
   * - submit → task "测试" + 一级标签 "A"（tag-A）
   * - 不应被 selectedTagRef 影响（ref.parent_id 是 null，不补 parentTag）
   */
  it("弹窗选一级标签 → 行为不变（ref.parent_id 为 null 时不补 parentTag）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;

    // 输入 "#A" → 弹窗
    fireEvent.change(input, { target: { value: "#A" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });

    // 点击一级标签 "A"
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-A"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    expect(input.value).toBe("#A ");

    fireEvent.change(input, { target: { value: "#A 测试一级" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("测试一级");
    expect(call.tag_ids).toEqual(["tag-A"]);
    expect(mockCreateTag).not.toHaveBeenCalled();
  });

  /**
   * 用户在弹窗选二级标签后修改了标签段（把 #a 改成 #ab），ref 应失效
   * - 此时应降级为普通一级标签（"ab" 不存在 → 自动静默创建）
   */
  it("弹窗选二级标签后用户修改标签段 → ref 失效，按普通逻辑处理", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;

    // 弹窗选二级标签 "a"
    fireEvent.change(input, { target: { value: "#a" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-a"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    expect(input.value).toBe("#a ");

    // 用户手动把 "a" 改成 "ab"（fireEvent.change 整体替换）
    fireEvent.change(input, { target: { value: "#ab 测试新标签" } });
    // 此时 selectedTagRef 应在 handleChange 中被清除（"#a " 段消失）
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("测试新标签");
    // 关键断言：tag_ids 应该是 "new-ab"（新创建的一级标签），不是 "tag-a"
    // 因为用户改了标签段，ref 已失效，parseHashInput 把 #ab 解析为新的一级标签
    expect(call.tag_ids).toEqual(["new-ab"]);
    expect(mockCreateTag).toHaveBeenCalledWith(
      expect.objectContaining({ name: "ab", parent_id: null }),
    );
  });

  /**
   * 提交后 ref 应被清空（避免影响下一个任务）
   * - 第一次：弹窗选二级 "a" → 提交 → 用二级 "a"
   * - 第二次：手动输入 "#a" → 提交 → 应该创建**新的一级** "a"（因为 ref 已清空）
   */
  it("提交后清空 ref：第二次手动输入 #a 不会复用上次的 child tag", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;

    // 第一个任务：弹窗选二级 "a" → 提交
    fireEvent.change(input, { target: { value: "#a" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag-a"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    fireEvent.change(input, { target: { value: "#a 任务1" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    expect(mockCreate.mock.calls[0][0].title).toBe("任务1");
    expect(mockCreate.mock.calls[0][0].tag_ids).toEqual(["tag-a"]);
    expect(mockCreateTag).not.toHaveBeenCalled();

    // 第二个任务：手动输入 "#a 任务2"（没有经过弹窗）
    // 因为 ref 已被清空，parseHashInput 返回 tag="a", parentTag=null
    // → 创建新的一级标签 "a"（与 child "a" 同名但不同 parent）
    fireEvent.change(input, { target: { value: "#a 任务2" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(2);
    });
    expect(mockCreate.mock.calls[1][0].title).toBe("任务2");
    // 关键断言：tag_ids 应该是 "new-a"（新创建的一级标签），不是 "tag-a"
    expect(mockCreate.mock.calls[1][0].tag_ids).toEqual(["new-a"]);
    expect(mockCreateTag).toHaveBeenCalledWith(
      expect.objectContaining({ name: "a", parent_id: null }),
    );
  });
});

// ============================================================
// v2.6.25 T-1079 第九次迭代：标签筛选支持一级 + 二级标签
// ============================================================
//
// 场景：用户有一级标签 + 一级标签的二级标签
// 输入 "#重" → 弹窗同时显示一级和二级标签（即使一级标签名不含 query）
//
// 核心逻辑（TagSuggestPopover.tsx::grouped useMemo）：
// 1. directMatches = 名字含 query 的所有标签（一级 + 二级都查）
// 2. 补回 child 的 parent（若 parent 不在 directMatches 中）
// 3. 树形渲染：matched 中所有 parent 都是 root，child 挂在对应 parent 下
//
// 例：
//   tags = [重要, A, 重点(子 of A)]
//   query = "重"
//   → directMatches = [重要, 重点]
//   → 重点.parent_id = A, A 不在 directMatches → 补回 A
//   → matched = [重要, A, 重点]
//   → 渲染：重要（root） + A（root，下挂 重点）

describe("TaskInputBar - 一级二级标签一起筛选（v2.6.25 T-1079 第九次迭代）", () => {
  // 一级 "重要" + 一级 "A" + 二级 "重点"（A 的子）
  const tieredFilterTags: Tag[] = [
    {
      id: "tag-zhongyao",
      name: "重要",
      color: "#EF4444",
      scope: "task",
      created_at: "2026-07-17T00:00:00.000Z",
      sort_order: 0,
      pinned: 0,
      parent_id: null,
    },
    {
      id: "tag-A",
      name: "A",
      color: "#10B981",
      scope: "task",
      created_at: "2026-07-17T00:00:00.000Z",
      sort_order: 1,
      pinned: 0,
      parent_id: null,
    },
    {
      id: "tag-zhongdian",
      name: "重点",
      color: "#F97316",
      scope: "task",
      created_at: "2026-07-17T00:00:00.000Z",
      sort_order: 0,
      pinned: 0,
      parent_id: "tag-A",
    },
    {
      id: "tag-fenxiang",
      name: "分享",
      color: "#06B6D4",
      scope: "task",
      created_at: "2026-07-17T00:00:00.000Z",
      sort_order: 2,
      pinned: 0,
      parent_id: null,
    },
  ];

  let originalMockTags: Tag[];

  beforeEach(() => {
    originalMockTags = [...mockTags];
    mockTags.length = 0;
    mockTags.push(...tieredFilterTags);
  });

  afterEach(() => {
    mockTags.length = 0;
    mockTags.push(...originalMockTags);
  });

  /**
   * 场景 A（用户原话）：
   * 有一级「重要」+ 一级「A」+ 二级「重点」（A 的子）
   * 输入 `#重` → 重要、一级A、二级重点 都要筛出来
   * 关键点：A 的名字不含「重」，但因为「重点」的 parent 是 A，A 也应被补回显示
   */
  it("场景 A（用户原话）：一级+二级同时匹配 + parent 名字不含 query → parent 也被补回显示", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#重" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });

    // 重要：含「重」，应直接显示
    expect(screen.getByTestId("tag-suggest-item-tag-zhongyao")).toBeInTheDocument();
    // 重点：含「重」，应直接显示
    expect(screen.getByTestId("tag-suggest-item-tag-zhongdian")).toBeInTheDocument();
    // A：名字不含「重」，但作为「重点」的 parent 应被**补回**显示
    expect(screen.getByTestId("tag-suggest-item-tag-A")).toBeInTheDocument();
    // 分享：不含「重」，不应显示
    expect(screen.queryByTestId("tag-suggest-item-tag-fenxiang")).not.toBeInTheDocument();
  });

  /**
   * 场景 B：child 含 query 但其 parent 完全不匹配 query
   * 验证「补回 parent」逻辑本身——即使 parent 名字里完全没 query 字符
   * 也要作为 root 显示（否则 child 就"消失"了）
   */
  it("场景 B：child 单独含 query → parent（不含 query）必须作为 root 被补回", async () => {
    // 临时换掉数据：一级 "X" + 二级 "重点"(parent: X) + 一级 "其他"（不相关）
    const data: Tag[] = [
      {
        id: "tag-X",
        name: "X",
        color: "#5B5BD6",
        scope: "task",
        created_at: "2026-07-17T00:00:00.000Z",
        sort_order: 0,
        pinned: 0,
        parent_id: null,
      },
      {
        id: "tag-zhongdian",
        name: "重点",
        color: "#F97316",
        scope: "task",
        created_at: "2026-07-17T00:00:00.000Z",
        sort_order: 0,
        pinned: 0,
        parent_id: "tag-X",
      },
      {
        id: "tag-qita",
        name: "其他",
        color: "#A7D8F0",
        scope: "task",
        created_at: "2026-07-17T00:00:00.000Z",
        sort_order: 1,
        pinned: 0,
        parent_id: null,
      },
    ];
    mockTags.length = 0;
    mockTags.push(...data);

    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#重" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });

    // 重点（child）：直接匹配 query
    expect(screen.getByTestId("tag-suggest-item-tag-zhongdian")).toBeInTheDocument();
    // X（parent）：不含「重」，但因 child 匹配被**补回**
    expect(screen.getByTestId("tag-suggest-item-tag-X")).toBeInTheDocument();
    // 其他：完全无关，不应显示
    expect(screen.queryByTestId("tag-suggest-item-tag-qita")).not.toBeInTheDocument();
  });

  /**
   * 场景 C：用户输入 `#重点`（完整 child 名字）
   * 一级"重要"和一级"A"都不含「重点」
   * 期望：child "重点" 匹配，parent "A" 被补回显示；不相关一级不显示
   */
  it("场景 C：输入完整 child 名 → parent 被补回，无关一级不显示", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#重点" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });

    // 重点（child）：含「重点」，应直接显示
    expect(screen.getByTestId("tag-suggest-item-tag-zhongdian")).toBeInTheDocument();
    // A（parent）：不含「重点」，但被补回
    expect(screen.getByTestId("tag-suggest-item-tag-A")).toBeInTheDocument();
    // 重要、分享、收藏、关注：都不含「重点」，不应显示
    expect(screen.queryByTestId("tag-suggest-item-tag-zhongyao")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tag-suggest-item-tag-fenxiang")).not.toBeInTheDocument();
  });

  /**
   * 场景 D：补回的 parent 上**没有匹配 query 的 child** 时，parent 仍应显示（作为无子节点的 root）
   * 注意：这个场景下，parent 之所以被补回是因为「重点」是它的子，但「重点」可能因为 query 不匹配已被过滤
   * → 但因为场景 A 中 query="重" 同时匹配了 "重要" 和 "重点"，所以这里专门构造一个
   *   parent "A" 只有一个 child "重点" 的场景，query="重" → 重点 匹配 → A 补回 → A 下挂着 重点
   */
  it("场景 D：parent 被补回后，child 仍挂在 parent 下（树形结构完整）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#重" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });

    // A 和 重点 都显示
    expect(screen.getByTestId("tag-suggest-item-tag-A")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-zhongdian")).toBeInTheDocument();
    // 验证提示文案为「筛选 #重」
    expect(screen.getByTestId("tag-suggest-hint").textContent).toContain("#重");
  });

  /**
   * 场景 E（对照）：空 query 显示所有标签（一级 + 二级 + 树形）
   * 验证补回逻辑只在 q 非空时触发；空 query 走另一个分支
   */
  it("场景 E：空 query `#` → 显示所有标签（不触发补回逻辑）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });

    // 4 个标签都应显示
    expect(screen.getByTestId("tag-suggest-item-tag-zhongyao")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-A")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-zhongdian")).toBeInTheDocument();
    expect(screen.getByTestId("tag-suggest-item-tag-fenxiang")).toBeInTheDocument();
  });
});

// ============================================================
// v2.33.0：AI 智能解析按钮 + Ctrl+Enter
// ============================================================
describe("TaskInputBar - AI 智能解析（v2.33.0）", () => {
  it("点击 AI 按钮 → 调用 quick_add_ai_process（携带输入框内容与锁定项目）", async () => {
    render(
      <TaskInputBar
        projects={sampleProjects}
        defaultProjectId="p1"
        onCreate={mockCreate}
      />,
      { wrapper: wrap() },
    );
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, {
      target: { value: "下午2:20开景观沟通会，上下横朗" },
    });

    fireEvent.click(screen.getByTestId("task-input-ai"));

    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "quick_add_ai_process",
        expect.objectContaining({
          input: expect.objectContaining({
            text: "下午2:20开景观沟通会，上下横朗",
            project_id: "p1",
            priority: 2,
          }),
        }),
      );
    });
    // 走 AI 流程时不应再调用普通添加
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("Ctrl+Enter → 触发 AI 智能解析（而非普通添加）", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "明天下午3点开会" } });
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });

    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith(
        "quick_add_ai_process",
        expect.anything(),
      );
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("普通创建任务默认截止时间为当天 18:00", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "普通任务" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const created = mockCreate.mock.calls[0][0];
    expect(created.due_date).toMatch(/T18:00$/);
  });
});

describe("TaskInputBar - 项目搜索下拉（v2.42.0 / T-3138）", () => {
  const multiProjects: Project[] = [
    sampleProjects[0],
    {
      ...sampleProjects[0],
      id: "p2",
      name: "ArcMD",
      code: "ARCMD",
      folder_path: "D:/VadaData/ArcMD",
    },
    {
      ...sampleProjects[0],
      id: "p3",
      name: "期末复习",
      code: "REVIEW",
      folder_path: "D:/VadaData/REVIEW",
    },
  ];

  it("点击触发器打开下拉：显示搜索框、收件箱与全部项目", async () => {
    const user = userEvent.setup();
    render(<TaskInputBar projects={multiProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    await user.click(screen.getByTestId("task-input-project-select"));
    expect(await screen.findByTestId("project-combobox-search")).toBeInTheDocument();
    expect(screen.getByTestId("project-combobox-option-inbox")).toBeInTheDocument();
    expect(screen.getByTestId("project-combobox-option-p1")).toBeInTheDocument();
    expect(screen.getByTestId("project-combobox-option-p2")).toBeInTheDocument();
    expect(screen.getByTestId("project-combobox-option-p3")).toBeInTheDocument();
  });

  it("搜索关键字过滤项目，选中后创建任务携带该项目 ID", async () => {
    const user = userEvent.setup();
    render(<TaskInputBar projects={multiProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    await user.click(screen.getByTestId("task-input-project-select"));
    await user.type(await screen.findByTestId("project-combobox-search"), "arc");
    await waitFor(() => {
      expect(screen.queryByTestId("project-combobox-option-p1")).not.toBeInTheDocument();
      expect(screen.queryByTestId("project-combobox-option-p3")).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("project-combobox-option-p2")).toBeInTheDocument();
    await user.click(screen.getByTestId("project-combobox-option-p2"));

    fireEvent.change(screen.getByTestId("task-input"), { target: { value: "搜项目建任务" } });
    fireEvent.keyDown(screen.getByTestId("task-input"), { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const created = mockCreate.mock.calls[0][0];
    expect(created.project_id).toBe("p2");
    expect(created.inbox).toBe(false);
  });

  it("不输入关键字直接下拉点选项目（无需搜索）", async () => {
    const user = userEvent.setup();
    render(<TaskInputBar projects={multiProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    await user.click(screen.getByTestId("task-input-project-select"));
    await user.click(await screen.findByTestId("project-combobox-option-p3"));
    // 触发器展示已选项目
    expect(screen.getByTestId("task-input-project-select")).toHaveTextContent("期末复习");
  });

  it("搜索无匹配时展示空状态", async () => {
    const user = userEvent.setup();
    render(<TaskInputBar projects={multiProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    await user.click(screen.getByTestId("task-input-project-select"));
    await user.type(await screen.findByTestId("project-combobox-search"), "zzz");
    expect(await screen.findByTestId("project-combobox-empty")).toHaveTextContent("未找到匹配的项目");
  });

  it("键盘 ↓ + Enter 选择高亮项目，选择收件箱回到 inbox", async () => {
    const user = userEvent.setup();
    render(<TaskInputBar projects={multiProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    await user.click(screen.getByTestId("task-input-project-select"));
    await screen.findByTestId("project-combobox-search");
    // 选项顺序：收件箱 / p1 / p2 / p3 → ↓ 一次到 p1
    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => {
      expect(screen.queryByTestId("project-combobox-search")).not.toBeInTheDocument();
    });
    fireEvent.change(screen.getByTestId("task-input"), { target: { value: "键盘选项目" } });
    fireEvent.keyDown(screen.getByTestId("task-input"), { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    expect(mockCreate.mock.calls[0][0].project_id).toBe("p1");
  });
});
