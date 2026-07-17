/**
 * TaskInputBar 组件测试（v2.6.23 T-1077.5）
 *
 * 覆盖：
 * - 渲染：默认 placeholder + 项目 select + 添加按钮
 * - 输入 # → 弹窗出现
 * - 输入 #Code 编程任务 + Enter → onCreate 被调用，传入 tag_ids + title="编程任务"
 * - 输入 #Code（无 title）+ Enter → toast 错误，未提交
 * - 弹窗选择已有 tag → 该 tag 进 pending；Enter → 提交带该 tag
 * - 弹窗创建新 tag → mock createTag 返回新 tag，提交带该 tag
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
    id: "tag1",
    name: "Code",
    color: "#5B5BD6",
    scope: "task",
    created_at: "2026-07-16T00:00:00.000Z",
    sort_order: 0,
    pinned: 0,
  },
  {
    id: "tag2",
    name: "Bug",
    color: "#EF4444",
    scope: "task",
    created_at: "2026-07-16T00:00:00.000Z",
    sort_order: 1,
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

  it("输入 # 触发 tag 弹窗", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
  });

  it("输入普通文本（无 #）不触发弹窗", () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "普通任务" } });
    expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
  });

  it("#Code 编程任务 + Enter → onCreate 接收 title='编程任务' tag_ids=[tag1]", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#Code 编程任务" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("编程任务");
    expect(call.tag_ids).toEqual(["tag1"]);
  });

  it("#Code（无 title）+ Enter → toast 错误，未提交", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input");
    fireEvent.change(input, { target: { value: "#Code" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalled();
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  /**
   * v2.6.23 T-1078：选完标签后**不再剥离** input 文本
   * - 之前：stripTagFromValue + setTitle(stripped) + setPendingTag → 用户感觉"右侧多 chip"
   * - 现在：仅关闭弹窗，input 文字保持原样 `#Code`，回车时统一解析
   */
  it("弹窗选择已有 tag → 关闭弹窗但保留 #Code 文本；继续输入 title + Enter → 提交带 tag", async () => {
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    // 第一步：输入 #Code → 弹窗弹出（行尾匹配 #xxx 模式）
    fireEvent.change(input, { target: { value: "#Code" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    // 第二步：点击 tag1（已有标签），弹窗关闭
    fireEvent.click(screen.getByTestId("tag-suggest-item-tag1"));
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    // v2.6.23 T-1078：input 文字保留不动（不剥离 #Code 段）
    expect(input.value).toBe("#Code");
    // 不再有 pendingBadge chip
    expect(screen.queryByTestId("task-input-pending-tag")).not.toBeInTheDocument();
    // 第三步：用户继续输入 title（追加在 #Code 后）
    fireEvent.change(input, { target: { value: "#Code 编程任务" } });
    // Enter 提交
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("编程任务");
    expect(call.tag_ids).toEqual(["tag1"]);
  });

  it("弹窗创建新 tag → mock createTag 返回新 tag；保留 #xxx 文本 + Enter 提交带该 tag", async () => {
    const newTag: Tag = {
      id: "newTag",
      name: "新标签",
      color: "#A7D8F0",
      scope: "task",
      created_at: "2026-07-16T00:00:00.000Z",
      sort_order: 0,
      pinned: 0,
    };
    mockCreateTag.mockResolvedValue(newTag);
    render(<TaskInputBar projects={sampleProjects} onCreate={mockCreate} />, { wrapper: wrap() });
    const input = screen.getByTestId("task-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "#新标签" } });
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-popover")).toBeInTheDocument();
    });
    // 点击「创建 #新标签」按钮
    fireEvent.click(screen.getByTestId("tag-suggest-create"));
    await waitFor(() => {
      expect(mockCreateTag).toHaveBeenCalled();
    });
    // 弹窗关闭
    await waitFor(() => {
      expect(screen.queryByTestId("tag-suggest-popover")).not.toBeInTheDocument();
    });
    // v2.6.23 T-1078：input 文字保留不动
    expect(input.value).toBe("#新标签");
    // 用户继续输入 title
    fireEvent.change(input, { target: { value: "#新标签 任务内容" } });
    // Enter 提交
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
    const call = mockCreate.mock.calls[0][0];
    expect(call.title).toBe("任务内容");
    expect(call.tag_ids).toEqual(["newTag"]);
  });
});
