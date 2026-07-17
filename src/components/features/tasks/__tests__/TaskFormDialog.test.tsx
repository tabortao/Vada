/**
 * TaskFormDialog 组件测试
 *
 * v2.6.23 T-1078.3 覆盖：
 * - 标签行渲染（编辑 / 新建都可见）
 * - 编辑模式初始化 tag_ids
 * - + 添加标签按钮：点击展开 Popover
 * - 选中已有 tag → tagIds 列表新增
 * - 移除 tag → tagIds 列表减少
 * - 提交时 onSubmit 接收 tag_ids
 *
 * 注意：TagSuggestPopover 内部用 useNavigate，因此 wrapper 必须包 BrowserRouter。
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";

import { TaskFormDialog } from "../TaskFormDialog";
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";

/** mock 标签列表 */
const sampleTags: Tag[] = [
  { id: "tag-1", name: "编程", color: "#A7D8F0", icon: "💻", scope: "task", parent_id: null, sort_order: 0, pinned: 0, created_at: "2026-07-16T00:00:00.000Z" },
  { id: "tag-2", name: "工作", color: "#FFD9B3", icon: "💼", scope: "task", parent_id: null, sort_order: 1, pinned: 0, created_at: "2026-07-16T00:00:00.000Z" },
  { id: "tag-3", name: "学习", color: "#D6F0E5", icon: "📚", scope: "task", parent_id: null, sort_order: 2, pinned: 0, created_at: "2026-07-16T00:00:00.000Z" },
];

// v2.6.23：mock 标签 hooks（标签数据源）
vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: sampleTags }),
  useTagTree: () => ({ data: [] }),
  useCreateTag: () => ({
    mutateAsync: vi.fn(async (input: { name: string }) => ({
      id: `new-${input.name}`,
      name: input.name,
      color: "#A7D8F0",
      icon: null,
      scope: "task",
      parent_id: null,
      sort_order: 0,
      pinned: 0,
      created_at: new Date().toISOString(),
    })),
    mutate: vi.fn(),
    isPending: false,
  }),
  useUpdateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useDeleteTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useReorderTags: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useSetTagPinned: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
}));

/**
 * 为所有 render 提供 QueryClientProvider + BrowserRouter
 * 原因：TaskFormDialog 内部 TagSuggestPopover 用 useNavigate 跳转 / 关闭
 */
function createWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <BrowserRouter>{children}</BrowserRouter>
      </QueryClientProvider>
    );
  };
}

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
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Vada",
    color: "#5B5BD6",
  },
];

const baseTask: Task = {
  id: "t1",
  project_id: "p1",
  title: "编辑任务",
  description: "原描述",
  priority: 2,
  status: "short_term",
  due_date: null,
  started_at: null,
  completed_at: null,
  estimated_minutes: null,
  actual_minutes: 0,
  is_favorite: false,
  inbox: false,
  created_at: "2026-07-16T00:00:00.000Z",
  updated_at: "2026-07-16T00:00:00.000Z",
  tag_ids: ["tag-1", "tag-2"],
};

describe("TaskFormDialog（v2.6.23 T-1078.3 标签编辑）", () => {
  it("编辑模式：渲染标签行 + 初始化 tag_ids", () => {
    render(
      <TaskFormDialog
        open
        onOpenChange={vi.fn()}
        task={baseTask}
        projects={sampleProjects}
        onSubmit={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    // 标签行存在
    expect(screen.getByText("标签")).toBeInTheDocument();
    // 初始 tag_ids 渲染两个徽章
    expect(screen.getByText("编程")).toBeInTheDocument();
    expect(screen.getByText("工作")).toBeInTheDocument();
    // + 添加标签按钮存在
    expect(screen.getByTestId("task-form-add-tag")).toBeInTheDocument();
  });

  it("新建模式：标签行存在但 tag_ids 为空", () => {
    render(
      <TaskFormDialog
        open
        onOpenChange={vi.fn()}
        task={null}
        projects={sampleProjects}
        onSubmit={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    // 标签行存在
    expect(screen.getByText("标签")).toBeInTheDocument();
    // + 添加标签按钮存在
    expect(screen.getByTestId("task-form-add-tag")).toBeInTheDocument();
    // 没有徽章
    expect(screen.queryByText("编程")).not.toBeInTheDocument();
  });

  it("点击 + 添加标签按钮展开 Popover", async () => {
    const user = userEvent.setup();
    render(
      <TaskFormDialog
        open
        onOpenChange={vi.fn()}
        task={null}
        projects={sampleProjects}
        onSubmit={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    await user.click(screen.getByTestId("task-form-add-tag"));

    // Popover 出现（含 TagSuggestPopover）
    await waitFor(() => {
      expect(screen.getByTestId("task-form-tag-popover")).toBeInTheDocument();
    });
  });

  it("选中已有 tag：tagIds 列表新增", async () => {
    const user = userEvent.setup();
    render(
      <TaskFormDialog
        open
        onOpenChange={vi.fn()}
        task={null}
        projects={sampleProjects}
        onSubmit={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    // 打开 Popover
    await user.click(screen.getByTestId("task-form-add-tag"));
    await waitFor(() => {
      expect(screen.getByTestId("task-form-tag-popover")).toBeInTheDocument();
    });

    // 在 Popover 内点击「学习」徽章（TagSuggestPopover 用 tag-suggest-item-{id}）
    await waitFor(() => {
      expect(screen.getByTestId("tag-suggest-item-tag-3")).toBeInTheDocument();
    });
    await user.click(screen.getByTestId("tag-suggest-item-tag-3"));

    // Popover 关闭，徽章出现在外部
    await waitFor(() => {
      expect(screen.getByTestId("tag-badge-tag-3")).toBeInTheDocument();
    });
  });

  it("移除 tag：tagIds 列表减少", async () => {
    const user = userEvent.setup();
    render(
      <TaskFormDialog
        open
        onOpenChange={vi.fn()}
        task={baseTask} // 初始有 [tag-1, tag-2]
        projects={sampleProjects}
        onSubmit={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );

    // 初始两个徽章
    expect(screen.getByTestId("tag-badge-tag-1")).toBeInTheDocument();
    expect(screen.getByTestId("tag-badge-tag-2")).toBeInTheDocument();

    // 点击 tag-1 的移除按钮（TagBadge 用 tag-badge-remove-{id}）
    const removeBtn1 = screen.getByTestId("tag-badge-remove-tag-1");
    await user.click(removeBtn1);

    // tag-1 消失，tag-2 保留
    await waitFor(() => {
      expect(screen.queryByTestId("tag-badge-tag-1")).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("tag-badge-tag-2")).toBeInTheDocument();
  });

  it("提交时 onSubmit 接收 tag_ids 数组", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(
      <TaskFormDialog
        open
        onOpenChange={vi.fn()}
        task={null}
        projects={sampleProjects}
        onSubmit={onSubmit}
      />,
      { wrapper: createWrapper() },
    );

    // 必须先填标题
    const titleInput = screen.getByPlaceholderText("任务标题");
    await user.type(titleInput, "新任务");

    // 提交（DialogFooter 中的「创建」按钮）
    const submitBtn = screen.getByRole("button", { name: "创建" });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    // onSubmit 接收的入参应含 tag_ids: []
    const submitArg = onSubmit.mock.calls[0][0];
    expect(submitArg.tag_ids).toEqual([]);
    expect(submitArg.title).toBe("新任务");
  });
});
