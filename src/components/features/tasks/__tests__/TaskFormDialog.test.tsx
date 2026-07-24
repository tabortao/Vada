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
 * v2.15.0 T-3060 覆盖：
 * - 编辑模式预填 remind_at（从 useReminder 加载）
 * - 新建模式 remind_at 默认空
 * - 改变 due_date 自动建议 remind_at
 * - 提交时设置/移除 reminder（after onSubmit 顺序：先 saveTask 再 saveReminder）
 *
 * 注意：TagSuggestPopover 内部用 useNavigate，因此 wrapper 必须包 BrowserRouter。
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";

import { TaskFormDialog } from "../TaskFormDialog";
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";
import type { TaskReminder } from "@/types/reminder";

// v2.15.0 T-3060：mock useReminder 整个模块
const mockUseReminder = vi.fn<() => { data: TaskReminder | null | undefined }>(
  () => ({ data: undefined }),
);
const mockSetReminder = { mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false };
const mockRemoveReminder = { mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false };

vi.mock("@/hooks/useReminder", () => ({
  useReminder: (...args: unknown[]) => mockUseReminder(),
  useSetReminder: () => mockSetReminder,
  useRemoveReminder: () => mockRemoveReminder,
  useSnoozeReminder: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
}));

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

// =============================================================================
// v2.15.0 T-3060：编辑任务中可设置提醒时间
// =============================================================================

describe("TaskFormDialog（v2.15.0 T-3060 提醒时间字段）", () => {
  beforeEach(() => {
    mockUseReminder.mockReturnValue({ data: undefined });
    mockSetReminder.mutateAsync.mockReset();
    mockRemoveReminder.mutateAsync.mockReset();
    mockSetReminder.mutateAsync.mockResolvedValue({
      id: "rem-1",
      task_id: "t1",
      remind_at: "2026-07-25T08:00:00.000Z",
      created_at: "2026-07-24T00:00:00.000Z",
      updated_at: "2026-07-24T00:00:00.000Z",
    });
    mockRemoveReminder.mutateAsync.mockResolvedValue(undefined);
  });

  it("编辑模式 + 已有 reminder → remind_at 字段预填", async () => {
    mockUseReminder.mockReturnValue({
      data: {
        id: "rem-1",
        task_id: "t1",
        remind_at: "2026-07-25T08:00:00.000Z",
        created_at: "2026-07-24T00:00:00.000Z",
        updated_at: "2026-07-24T00:00:00.000Z",
      },
    });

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

    const remindInput = await screen.findByTestId("task-form-remind-at");
    // 2026-07-25T08:00 本地（toLocalDateTimeInputValue 转换后）非空
    expect((remindInput as HTMLInputElement).value).not.toBe("");
  });

  it("编辑模式 + 无 reminder → remind_at 字段为空", () => {
    mockUseReminder.mockReturnValue({ data: null });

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

    const remindInput = screen.getByTestId("task-form-remind-at") as HTMLInputElement;
    expect(remindInput.value).toBe("");
  });

  it("新建模式：remind_at 字段默认空", () => {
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

    const remindInput = screen.getByTestId("task-form-remind-at") as HTMLInputElement;
    expect(remindInput.value).toBe("");
  });

  it("编辑模式修改 due_date → 自动建议 remind_at = due_date（仅当 remind_at 为空）", async () => {
    const user = userEvent.setup();
    mockUseReminder.mockReturnValue({ data: null }); // 无 reminder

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

    const dueInput = screen.getByTestId("task-form-due-date") as HTMLInputElement;
    const remindInput = screen.getByTestId("task-form-remind-at") as HTMLInputElement;

    // 初始 remind_at 为空
    expect(remindInput.value).toBe("");

    // 设置 due_date
    await user.type(dueInput, "2026-07-25T08:00");
    // 触发 blur 让 onChange 完成
    fireEvent.blur(dueInput);

    // remind_at 自动填充为 due_date
    await waitFor(() => {
      expect(remindInput.value).toBe("2026-07-25T08:00");
    });
  });

  it("编辑模式用户先设 remind_at，再设 due_date → remind_at 不被覆盖", async () => {
    const user = userEvent.setup();
    mockUseReminder.mockReturnValue({ data: null });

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

    const dueInput = screen.getByTestId("task-form-due-date") as HTMLInputElement;
    const remindInput = screen.getByTestId("task-form-remind-at") as HTMLInputElement;

    // 用户先设 remind_at
    fireEvent.change(remindInput, { target: { value: "2026-07-24T07:30" } });
    expect(remindInput.value).toBe("2026-07-24T07:30");

    // 再设 due_date
    fireEvent.change(dueInput, { target: { value: "2026-07-25T08:00" } });

    // remind_at 保持不变
    expect(remindInput.value).toBe("2026-07-24T07:30");
  });

  it("提交时：remind_at 有值 + 任务保存成功 → setReminder 被调用", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "t1", title: "x" });
    const user = userEvent.setup();
    mockUseReminder.mockReturnValue({ data: null });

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

    // 填标题
    const titleInput = screen.getByPlaceholderText("任务标题");
    await user.type(titleInput, "明天跑步");

    // 设 due_date 和 remind_at
    const dueInput = screen.getByTestId("task-form-due-date") as HTMLInputElement;
    const remindInput = screen.getByTestId("task-form-remind-at") as HTMLInputElement;
    fireEvent.change(dueInput, { target: { value: "2026-07-25T08:00" } });
    fireEvent.change(remindInput, { target: { value: "2026-07-25T08:00" } });

    // 提交
    const submitBtn = screen.getByRole("button", { name: "创建" });
    await user.click(submitBtn);

    // 等待 onSubmit 完成后 setReminder 被调用
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
    });
    // onSubmit mock 返回 { id: "t1" }，setReminder 会拿到 task_id="t1"
    await waitFor(() => {
      expect(mockSetReminder.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          task_id: "t1",
          remind_at: expect.stringContaining("2026-07-25"),
        }),
      );
    });
  });

  it("提交时：remind_at 为空 + 之前有 reminder → removeReminder 被调用", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "t1", title: "x" });
    const user = userEvent.setup();
    mockUseReminder.mockReturnValue({
      data: {
        id: "rem-1",
        task_id: "t1",
        remind_at: "2026-07-25T08:00:00.000Z",
        created_at: "2026-07-24T00:00:00.000Z",
        updated_at: "2026-07-24T00:00:00.000Z",
      },
    });

    render(
      <TaskFormDialog
        open
        onOpenChange={vi.fn()}
        task={baseTask}
        projects={sampleProjects}
        onSubmit={onSubmit}
      />,
      { wrapper: createWrapper() },
    );

    // 等待 useReminder 预填 remind_at
    const remindInput = await screen.findByTestId("task-form-remind-at") as HTMLInputElement;
    await waitFor(() => {
      expect(remindInput.value).not.toBe("");
    });

    // 用户清空 remind_at 字段
    fireEvent.change(remindInput, { target: { value: "" } });
    expect(remindInput.value).toBe("");

    // 提交
    const submitBtn = screen.getByRole("button", { name: "保存" });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(mockRemoveReminder.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ taskId: "t1" }),
      );
    });
  });

  it("提交时：remind_at 未变（且之前有 reminder）→ 不调 set/remove", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "t1", title: "x" });
    const user = userEvent.setup();
    // 已有 reminder，本地时区显示格式
    mockUseReminder.mockReturnValue({
      data: {
        id: "rem-1",
        task_id: "t1",
        remind_at: "2026-07-25T08:00:00.000Z",
        created_at: "2026-07-24T00:00:00.000Z",
        updated_at: "2026-07-24T00:00:00.000Z",
      },
    });

    render(
      <TaskFormDialog
        open
        onOpenChange={vi.fn()}
        task={baseTask}
        projects={sampleProjects}
        onSubmit={onSubmit}
      />,
      { wrapper: createWrapper() },
    );

    // 等到 remind_at 预填完成
    const remindInput = await screen.findByTestId("task-form-remind-at") as HTMLInputElement;
    await waitFor(() => {
      expect(remindInput.value).not.toBe("");
    });

    // 提交（不修改任何字段）
    const submitBtn = screen.getByRole("button", { name: "保存" });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
    });
    // 由于预填的 remind_at 与原 reminder 一致，不应调 set/remove
    await new Promise((r) => setTimeout(r, 50));
    expect(mockSetReminder.mutateAsync).not.toHaveBeenCalled();
    expect(mockRemoveReminder.mutateAsync).not.toHaveBeenCalled();
  });
});
