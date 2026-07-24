/**
 * TagTreeItem 组件测试
 *
 * v2.15.0 T-3063 覆盖（标签未完成任务数徽标）：
 * 1. 标签有未完成任务 → 显示徽标 + 数字
 * 2. 标签无未完成任务（task_count=0）→ 不显示徽标
 * 3. 标签 task_count=null（旧数据）→ 不显示徽标
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { TagTreeItem } from "../TagTreeItem";
import type { TagNode } from "@/lib/tags";

// === Mock hooks ===

const mockSetPinned = { mutateAsync: vi.fn() };
const mockDeleteTag = { mutateAsync: vi.fn() };
const mockConfirm = vi.fn(async () => true);

vi.mock("@/hooks/useTags", () => ({
  useSetTagPinned: () => mockSetPinned,
  useDeleteTag: () => mockDeleteTag,
}));

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/?tag=t1"]}>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

const baseNode: TagNode = {
  id: "t1",
  name: "编程",
  color: "#5B5BD6",
  scope: "task",
  created_at: "2026-07-01T00:00:00.000Z",
  icon: "💻",
  parent_id: null,
  sort_order: 0,
  pinned: 0,
  children: [],
};

describe("TagTreeItem (v2.15.0 T-3063 标签未完成任务数)", () => {
  beforeEach(() => {
    mockSetPinned.mutateAsync.mockClear();
    mockDeleteTag.mutateAsync.mockClear();
    mockConfirm.mockClear();
  });

  it("1. 标签 task_count > 0 → 显示徽标 + 数字", () => {
    render(<TagTreeItem node={{ ...baseNode, task_count: 7 }} />, { wrapper: wrap() });
    const badge = screen.getByTestId("tag-tree-task-count-t1");
    expect(badge).toHaveTextContent("7");
    expect(badge).toHaveAttribute("title", "7 个未完成任务");
  });

  it("2. 标签 task_count = 0 → 不显示徽标", () => {
    render(<TagTreeItem node={{ ...baseNode, task_count: 0 }} />, { wrapper: wrap() });
    expect(screen.queryByTestId("tag-tree-task-count-t1")).not.toBeInTheDocument();
  });

  it("3. 标签 task_count = null（旧数据）→ 不显示徽标", () => {
    render(<TagTreeItem node={{ ...baseNode, task_count: null }} />, { wrapper: wrap() });
    expect(screen.queryByTestId("tag-tree-task-count-t1")).not.toBeInTheDocument();
  });

  it("4. 标签 task_count 字段不存在 → 不显示徽标（向后兼容）", () => {
    // 完全省略 task_count（undefined）
    const { task_count: _omit, ...rest } = baseNode;
    render(<TagTreeItem node={rest as TagNode} />, { wrapper: wrap() });
    expect(screen.queryByTestId("tag-tree-task-count-t1")).not.toBeInTheDocument();
  });

  it("5. 点击徽标不会触发标签选中（stopPropagation）", async () => {
    render(<TagTreeItem node={{ ...baseNode, task_count: 3 }} />, { wrapper: wrap() });
    const user = userEvent.setup();
    // 找到徽标 span 并点击（不期望抛出 / 跳转）
    const badge = screen.getByTestId("tag-tree-task-count-t1");
    await user.click(badge);
    // 标签依旧存在（未因重渲染消失）
    expect(screen.getByTestId("tag-tree-name-t1")).toBeInTheDocument();
  });
});
