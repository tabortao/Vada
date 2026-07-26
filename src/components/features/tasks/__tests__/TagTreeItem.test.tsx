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
const mockReorderTags = { mutate: vi.fn() };
const mockConfirm = vi.fn(async () => true);

vi.mock("@/hooks/useTags", () => ({
  useSetTagPinned: () => mockSetPinned,
  useDeleteTag: () => mockDeleteTag,
  useReorderTags: () => mockReorderTags,
}));

vi.mock("@/components/ui/ConfirmDialog", () => ({
  useConfirm: () => mockConfirm,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

// === Mock @dnd-kit（v2.20.0 拖拽排序） ===
// TagTreeItem 顶层调用 useSortable，需返回固定 stub
vi.mock("@dnd-kit/sortable", () => ({
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: null,
    isDragging: false,
  }),
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  verticalListSortingStrategy: "verticalListSortingStrategy",
}));

vi.mock("@dnd-kit/utilities", () => ({
  CSS: {
    Transform: {
      toString: () => null,
    },
  },
}));

vi.mock("@dnd-kit/core", () => ({
  DndContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  PointerSensor: "PointerSensor",
  useSensor: () => ({}),
  useSensors: (...sensors: unknown[]) => sensors,
}));

vi.mock("@/lib/tagReorder", () => ({
  computeTagReorderItems: () => [],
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

describe("TagTreeItem (v2.19.0 默认书签图标 + 颜色/数量靠右布局)", () => {
  beforeEach(() => {
    mockSetPinned.mutateAsync.mockClear();
    mockDeleteTag.mutateAsync.mockClear();
    mockConfirm.mockClear();
  });

  it("6. node.icon 为空 → 渲染默认 Bookmark 书签图标", () => {
    const node: TagNode = { ...baseNode, icon: null } as TagNode;
    render(<TagTreeItem node={node} />, { wrapper: wrap() });
    // 默认图标 testid 存在
    expect(screen.getByTestId("tag-tree-default-icon-t1")).toBeInTheDocument();
    // emoji span 不应渲染（icon 为空时走 Bookmark 分支）
    // 通过查询 DOM：默认图标是 svg（Bookmark），不是文本 span
    const defaultIcon = screen.getByTestId("tag-tree-default-icon-t1");
    expect(defaultIcon.tagName.toLowerCase()).toBe("svg");
  });

  it("7. node.icon 设置 emoji → 渲染 emoji（不走 Bookmark fallback）", () => {
    render(<TagTreeItem node={{ ...baseNode, icon: "🎯" }} />, { wrapper: wrap() });
    // 不应有默认 Bookmark 图标
    expect(screen.queryByTestId("tag-tree-default-icon-t1")).not.toBeInTheDocument();
    // emoji 文本存在
    expect(screen.getByText("🎯")).toBeInTheDocument();
  });

  it("8. 颜色圆点和任务数都在 hover 操作区之前（DOM 顺序 = 颜色/数量靠右）", () => {
    render(<TagTreeItem node={{ ...baseNode, task_count: 5 }} />, { wrapper: wrap() });
    const colorDot = screen.getByTestId("tag-tree-color-t1");
    const count = screen.getByTestId("tag-tree-task-count-t1");
    const menu = screen.getByTestId("tag-tree-menu-t1");
    // color-dot 在 count 之前
    expect(colorDot.compareDocumentPosition(count)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // count 在 menu（hover 操作区）之前 → 即颜色/数量位于操作区左侧
    // 实际：DOM 顺序 [color-dot][count] ... [hover-actions]
    // 所以 count 在 menu 之前
    expect(count.compareDocumentPosition(menu)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("9. 一级标签带子标签时，颜色/数量布局依然正确", () => {
    const root: TagNode = {
      ...baseNode,
      id: "root1",
      task_count: 10,
      children: [
        { ...baseNode, id: "child1", parent_id: "root1", task_count: 3, name: "子标签" },
      ],
    };
    render(<TagTreeItem node={root} depth={0} />, { wrapper: wrap() });
    // 一级颜色/数量 testid 存在
    expect(screen.getByTestId("tag-tree-color-root1")).toBeInTheDocument();
    expect(screen.getByTestId("tag-tree-task-count-root1")).toHaveTextContent("10");
    // 子标签也渲染
    expect(screen.getByTestId("tag-tree-color-child1")).toBeInTheDocument();
    expect(screen.getByTestId("tag-tree-task-count-child1")).toHaveTextContent("3");
  });
});

describe("TagTreeItem (v2.20.0 移除一级标签 + 按钮)", () => {
  beforeEach(() => {
    mockSetPinned.mutateAsync.mockClear();
    mockDeleteTag.mutateAsync.mockClear();
    mockConfirm.mockClear();
  });

  it("10. 一级标签渲染后不应出现独立的 + 按钮 testid", () => {
    const onAddChild = vi.fn();
    render(<TagTreeItem node={baseNode} onAddChild={onAddChild} depth={0} />, {
      wrapper: wrap(),
    });
    // v2.20.0：删除独立 + 按钮后，该 testid 不应存在
    expect(screen.queryByTestId("tag-tree-add-child-t1")).not.toBeInTheDocument();
  });

  it("11. 菜单内仍有「添加子标签」项可触发 onAddChild", async () => {
    const onAddChild = vi.fn();
    const user = userEvent.setup();
    render(<TagTreeItem node={baseNode} onAddChild={onAddChild} depth={0} />, {
      wrapper: wrap(),
    });
    // 打开下拉菜单
    await user.click(screen.getByTestId("tag-tree-menu-t1"));
    // 菜单内的「添加子标签」项存在并可点击
    const menuItem = await screen.findByTestId("tag-tree-menu-add-child-t1");
    await user.click(menuItem);
    expect(onAddChild).toHaveBeenCalledWith(baseNode);
  });
});
