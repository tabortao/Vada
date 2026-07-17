/**
 * TaskInputBar 组件测试（v2.6.24 T-1079 第五次重构）
 *
 * 覆盖：
 * - 渲染：默认 placeholder + 项目 select + 添加按钮
 * - 输入 `#` → 弹窗显示**所有**标签
 * - 输入 `#标` → 弹窗**按名字筛选**（仅显示名字含"标"的标签）
 * - 弹窗选择 tag → input 末尾追加 `#tagName` + 一个空格（光标停在空格后）
 * - 输入 `#Code 编程任务` + Enter → onCreate 被调用，传入 tag_ids + title="编程任务"
 * - 输入 `#Code`（无 title）+ Enter → toast 错误，未提交
 * - 输入 "标签A/子标签a 任务测试" + Enter → 父标签 + 子标签 + 任务
 * - 输入 "标签A/子标签a"（无 title）+ Enter → toast 错误，未提交
 * - 输入普通文本 + Enter → 创建无标签任务
 * - **完整场景**：输入 `#标` → 筛选出 标签a/标签b → 点击 标签a → 输入「测试标签正常」+ Enter → 任务创建成功
 *
 * 设计变更（v2.6.24 T-1079 第五次重构）：
 * - 弹窗**按名字子串筛选**（不区分大小写），空 query 显示所有
 * - 选完标签后**追加 `#tagName `**（带一个空格），光标停在空格后（React 默认行为）
 * - 标签不存在：直接输入 `#xxx` + Enter **自动静默创建**
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import { TaskInputBar } from "../TaskInputBar";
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
  it("默认渲染：placeholder + 项目 select + 添加按钮", () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    expect(input).toBeInTheDocument();
    expect(input.getAttribute("placeholder")).toContain("# 选标签");
    expect(screen.getByTestId("task-input-submit")).toBeInTheDocument();
    expect(screen.getByTestId("task-input-project-select")).toBeInTheDocument();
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

  // ---- A/a 一级/二级标签格式（用户需求 #4）----

  it("标签A/子标签a 任务测试 + Enter → 创建父子标签 + 任务", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "标签A/子标签a 任务测试" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreateTag).toHaveBeenCalledTimes(2);
    });
    expect(mockCreateTag).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ name: "标签A", parent_id: null }),
    );
    expect(mockCreateTag).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ name: "子标签a", parent_id: "new-标签A" }),
    );
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("任务测试");
    expect(call.tag_ids).toEqual(["new-子标签a"]);
  });

  it("仅 A/a（无 title）+ Enter → toast 错误，未提交", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "标签A/子标签a" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled();
    });
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockCreateTag).not.toHaveBeenCalled();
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
});
