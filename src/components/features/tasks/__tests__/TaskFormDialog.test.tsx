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

/** v2.36.0：粘贴图片测试用（spy toast，避免 jsdom 里真实弹窗） */
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

/** v2.36.0：只替换二进制上传 hook，其余附件 hook 保持真实实现 */
const mockUploadBytes = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useAttachments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useAttachments")>();
  return {
    ...actual,
    useUploadAttachmentBytes: () => ({
      mutateAsync: mockUploadBytes,
      isPending: false,
    }),
  };
});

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
// v2.15.0 T-3060 / v2.16.0 T-3064：编辑任务中可设置提醒时间
// =============================================================================
//
// v2.16.0 T-3064 行为变更（用户要求）：
// - 自动建议源头从 due_date 改为 started_at（任务开始时间为准点提醒时间）
// - DateTimePicker 是 Popover + 隐藏 input 组合；fireEvent.change 在 hidden input 上
//   不会触发 React onChange（React value tracker 不识别），需走真实 UI 交互
//
// 测试策略：
// - 设置时间：点击 trigger → 点击日期 → 设置时分 → 点击「确定」
// - 清除时间：点击 trigger 上的 X 按钮（-clear testid）

/**
 * 工具：通过 DateTimePicker 真实 UI 设置时间
 * - 自动定位日历月份（向前/向后翻页直到包含目标月）
 * - 默认视图月=今天；2026-07 需向后翻一页（6月→7月）
 */
async function pickDateTime(
  user: ReturnType<typeof userEvent.setup>,
  testId: string,
  opts: { year: number; month: number; day: number; hour: number; minute: number },
) {
  // 1. 打开 popover
  await user.click(screen.getByTestId(`${testId}-trigger`));
  // 2. 定位月份：默认显示「今天」所在月，必要时翻页
  const expectedLabel = `${opts.year} 年 ${MONTH_LABELS[opts.month - 1]}`;
  // 最多翻 12 次（一年）
  for (let i = 0; i < 13; i++) {
    const popover = screen.queryByTestId(`${testId}-popover`);
    if (!popover) break;
    const labelEl = Array.from(popover.querySelectorAll("span")).find(
      (s) => s.textContent?.includes("年") && s.textContent?.includes("月"),
    );
    if (labelEl?.textContent === expectedLabel) break;
    const now = new Date();
    const isFuture =
      opts.year > now.getFullYear() ||
      (opts.year === now.getFullYear() && opts.month - 1 > now.getMonth());
    await user.click(
      screen.getByLabelText(isFuture ? "下个月" : "上个月"),
    );
  }
  // 3. 选日期
  await user.click(screen.getByTestId(`${testId}-day-${opts.day}`));
  // 4. 设时分
  await user.selectOptions(
    screen.getByTestId(`${testId}-hour`),
    String(opts.hour),
  );
  await user.selectOptions(
    screen.getByTestId(`${testId}-minute`),
    String(opts.minute),
  );
  // 5. 确定
  await user.click(screen.getByTestId(`${testId}-confirm`));
}

/** 月份中文标签（与 DateTimePicker 一致） */
const MONTH_LABELS = [
  "一月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "十一月", "十二月",
];

describe("TaskFormDialog（v2.15.0 T-3060 / v2.16.0 T-3064 提醒时间字段）", () => {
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

    // 等到预填完成
    await waitFor(() => {
      const trigger = screen.getByTestId("task-form-remind-at-trigger");
      expect(trigger.getAttribute("data-value")).not.toBe("");
    });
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

    const trigger = screen.getByTestId("task-form-remind-at-trigger");
    expect(trigger.getAttribute("data-value")).toBe("");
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

    const trigger = screen.getByTestId("task-form-remind-at-trigger");
    expect(trigger.getAttribute("data-value")).toBe("");
  });

  it("v2.16.0 T-3064：编辑模式修改 started_at → 自动建议 remind_at = started_at（仅当 remind_at 为空）", async () => {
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

    const remindTrigger = screen.getByTestId("task-form-remind-at-trigger");
    // 初始 remind_at 为空
    expect(remindTrigger.getAttribute("data-value")).toBe("");

    // 通过 UI 设置 started_at = 2026-07-25 08:00
    await pickDateTime(user, "task-form-started-at", {
      year: 2026,
      month: 7,
      day: 25,
      hour: 8,
      minute: 0,
    });

    // remind_at 自动填充为 started_at
    await waitFor(() => {
      expect(remindTrigger.getAttribute("data-value")).toBe("2026-07-25T08:00");
    });
  });

  it("v2.16.0 T-3064：编辑模式用户先设 remind_at，再设 started_at → remind_at 不被覆盖", async () => {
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

    const remindTrigger = screen.getByTestId("task-form-remind-at-trigger");

    // 用户先设 remind_at = 2026-07-24 07:30
    await pickDateTime(user, "task-form-remind-at", {
      year: 2026,
      month: 7,
      day: 24,
      hour: 7,
      minute: 30,
    });
    expect(remindTrigger.getAttribute("data-value")).toBe("2026-07-24T07:30");

    // 再设 started_at = 2026-07-25 08:00
    await pickDateTime(user, "task-form-started-at", {
      year: 2026,
      month: 7,
      day: 25,
      hour: 8,
      minute: 0,
    });

    // remind_at 保持不变
    expect(remindTrigger.getAttribute("data-value")).toBe("2026-07-24T07:30");
  });

  it("v2.16.0 T-3064：编辑模式修改 due_date 不会触发 remind_at 自动建议", async () => {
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

    const remindTrigger = screen.getByTestId("task-form-remind-at-trigger");
    expect(remindTrigger.getAttribute("data-value")).toBe("");

    // 设 due_date（不应该联动 remind_at）
    await pickDateTime(user, "task-form-due-date", {
      year: 2026,
      month: 7,
      day: 25,
      hour: 8,
      minute: 0,
    });

    // remind_at 仍然为空（due_date 改动不触发）
    expect(remindTrigger.getAttribute("data-value")).toBe("");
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

    // 设置 started_at（也会自动建议 remind_at，但这是新建模式，不触发）
    await pickDateTime(user, "task-form-started-at", {
      year: 2026,
      month: 7,
      day: 25,
      hour: 8,
      minute: 0,
    });
    // 显式设置 remind_at（覆盖自动建议或留空）
    await pickDateTime(user, "task-form-remind-at", {
      year: 2026,
      month: 7,
      day: 25,
      hour: 8,
      minute: 0,
    });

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
    const remindTrigger = await screen.findByTestId("task-form-remind-at-trigger");
    await waitFor(() => {
      expect(remindTrigger.getAttribute("data-value")).not.toBe("");
    });

    // 用户点击 trigger 上的清除按钮
    await user.click(screen.getByTestId("task-form-remind-at-clear"));
    expect(remindTrigger.getAttribute("data-value")).toBe("");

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
    const remindTrigger = await screen.findByTestId("task-form-remind-at-trigger");
    await waitFor(() => {
      expect(remindTrigger.getAttribute("data-value")).not.toBe("");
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

// =============================================================================
// v2.36.0 T-3131：任务编辑支持 Ctrl+V 粘贴图片
// =============================================================================

/** 构造剪贴板 paste 事件的 clipboardData（jsdom 不提供真实 DataTransferItem） */
function pastePayload(file: File) {
  return {
    clipboardData: {
      items: [{ kind: "file", type: file.type, getAsFile: () => file }],
    },
  };
}

describe("TaskFormDialog（v2.36.0 T-3131 粘贴图片）", () => {
  beforeEach(() => {
    mockUploadBytes.mockReset();
    mockUploadBytes.mockResolvedValue({ id: "a1" });
  });

  it("编辑模式：粘贴图片 → 走二进制上传（task_id / category=task）", async () => {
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

    const file = new File([new Uint8Array([1, 2, 3])], "shot.png", { type: "image/png" });
    fireEvent.paste(screen.getByPlaceholderText("任务标题"), pastePayload(file));

    await waitFor(() => {
      expect(mockUploadBytes).toHaveBeenCalledWith(
        expect.objectContaining({
          project_id: "p1",
          task_id: "t1",
          category: "task",
          file_name: "shot.png",
        }),
      );
    });
    // 图片字节以 number[] 传给 IPC
    expect(mockUploadBytes.mock.calls[0][0].data).toEqual([1, 2, 3]);
  });

  it("新建模式：粘贴图片 → 不上传，提示先保存任务", async () => {
    const { toast } = await import("sonner");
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

    const file = new File([new Uint8Array([1])], "shot.png", { type: "image/png" });
    fireEvent.paste(screen.getByPlaceholderText("任务标题"), pastePayload(file));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(mockUploadBytes).not.toHaveBeenCalled();
  });

  it("粘贴纯文本 → 不拦截、不上传", async () => {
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

    fireEvent.paste(screen.getByPlaceholderText("任务标题"), {
      clipboardData: {
        items: [{ kind: "string", type: "text/plain", getAsFile: () => null }],
      },
    });

    await new Promise((r) => setTimeout(r, 30));
    expect(mockUploadBytes).not.toHaveBeenCalled();
  });
});
