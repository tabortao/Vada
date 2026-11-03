/**
 * TaskDetailPanel 组件测试
 *
 * 覆盖：
 * - task 为 null 时不渲染
 * - 标题 / 项目徽章 / 优先级色点显示
 * - 关闭按钮触发 onClose
 * - Tab 切换正常（工作区 / 详情）
 * - 编辑按钮触发 onEdit
 * - 工作区 Tab：附件 + 专注启动器（两图标）
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";

import { TaskDetailPanel } from "../TaskDetailPanel";
import type { Task } from "@/types/task";

const mockStartFocus = vi.fn().mockResolvedValue({ id: "s1" });
const mockCloseFloatingBall = vi.fn();
const mockSendFloatingBallState = vi.fn();

/**
 * 为所有 render 提供 QueryClientProvider + BrowserRouter
 * v2.6.23 T-1077.6：TaskDetailPanel 详情 Tab 渲染 TagBadgeList 需要 useTags，
 * 内部 TagBadgeList 调用 onTagRemove 触发 useNavigate → 必须包 BrowserRouter。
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

// v2.6.23 T-1077.6：mock 标签 hooks
// v2.19.0：useTags data 改为可变（标签选择器测试需要注入标签数据）
const mockTagsData: Array<{
  id: string; name: string; color: string; scope: string; created_at: string;
  icon: string | null; parent_id: string | null; sort_order: number; pinned: number;
}> = [];
vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: mockTagsData }),
  useTagTree: () => ({ data: [] }),
  useCreateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useUpdateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useDeleteTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useReorderTags: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useSetTagPinned: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
}));

// mock 依赖（避免拉起 Tauri webview / focus hook / 设置 hook / 悬浮球）
vi.mock("@/components/features/attachments/AttachmentPanel", () => ({
  AttachmentPanel: ({ projectId, taskId }: { projectId: string; taskId?: string | null }) => (
    <div data-testid="attachment-panel-stub" data-project={projectId} data-task={taskId ?? ""}>
      Attachments
    </div>
  ),
}));

vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => ({ data: { current_session: null } }),
  useStartFocus: () => ({ mutateAsync: mockStartFocus, isPending: false }),
  useStopFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  usePauseFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useResumeFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useTaskTimeline: () => ({ data: [] }),
}));

vi.mock("@/hooks/useProjects", () => ({
  useProject: (id: string | undefined) => ({
    data: id
      ? {
          id: "p1",
          name: "Vada",
          notes: "项目描述测试",
          folder_path: "D:/VadaData/Vada",
        }
      : undefined,
  }),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: { pomodoro_default_minutes: 25 } }),
}));

// v2.19.0：useUpdateTask mock 共享，便于断言被调用参数
const mockUpdateTask = vi.fn();
const mockSetTaskStatus = vi.fn();

vi.mock("@/hooks/useTasks", () => ({
  useSetTaskStatus: () => ({ mutate: mockSetTaskStatus, isPending: false }),
  useUpdateTask: () => ({
    mutate: mockUpdateTask,
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
}));

vi.mock("@/hooks/useSubTasks", () => ({
  useSubTasks: () => ({ data: [] }),
  useCreateSubTask: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteSubTask: () => ({ mutate: vi.fn(), isPending: false }),
  useToggleSubTask: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateSubTask: () => ({ mutate: vi.fn(), isPending: false }),
}));

// v2.30.0：任务评论（工作区专注下方）
vi.mock("@/hooks/useTaskComments", () => ({
  useTaskComments: () => ({ data: [], isLoading: false }),
  useCreateTaskComment: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteTaskComment: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/lib/floatingBall", () => ({
  closeFloatingBall: (...args: unknown[]) => mockCloseFloatingBall(...args),
  sendFloatingBallState: (...args: unknown[]) => mockSendFloatingBallState(...args),
}));

// v2.6.20：mock 任务状态字典
vi.mock("@/hooks/useTaskStatuses", () => {
  const sampleStatuses = [
    { id: "s1", value: "todo", label: "待办", icon: "⏳", color: "#64748B", kind: "active", sort_order: 0, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s2", value: "doing", label: "进行中", icon: "📋", color: "#3B82F6", kind: "active", sort_order: 1, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s3", value: "short_term", label: "短期", icon: "📋", color: "#06B6D4", kind: "active", sort_order: 2, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s4", value: "long_term", label: "长期", icon: "🤔", color: "#8B5CF6", kind: "active", sort_order: 3, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s5", value: "done", label: "已完成", icon: "✅", color: "#10B981", kind: "completed", sort_order: 4, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s6", value: "cancelled", label: "已取消", icon: "🚫", color: "#EF4444", kind: "cancelled", sort_order: 5, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  ];
  return {
    useTaskStatuses: () => ({ data: sampleStatuses }),
    useTaskStatus: () => null,
    useTaskStatusOptions: () => sampleStatuses.map((s) => ({
      value: s.value, label: s.label, color: s.color, kind: s.kind, icon: s.icon, is_system: s.is_system, sort_order: s.sort_order,
    })),
    useTaskStatusMap: () => new Map(sampleStatuses.map((s) => [s.value, s])),
    useCreateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useUpdateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useDeleteTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useReorderTaskStatuses: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  };
});

const sampleTask: Task = {
  id: "t1",
  project_id: "p1",
  title: "写周报",
  description: "本周完成 M3-C",
  priority: 1,
  status: "doing",
  due_date: "2026-07-15T00:00:00.000Z",
  started_at: null,
  completed_at: null,
  estimated_minutes: 60,
  actual_minutes: 30,
  is_favorite: false,
  inbox: false,
  created_at: "2026-07-08T00:00:00.000Z",
  updated_at: "2026-07-08T00:00:00.000Z",
  tag_ids: [],
};

describe("TaskDetailPanel", () => {
  it("task 为 null 时不渲染", () => {
    const { container } = render(
      <TaskDetailPanel task={null} onClose={() => {}} />,
      { wrapper: createWrapper() },
    );
    expect(container.firstChild).toBeNull();
  });

  it("渲染标题 / 项目徽章 / 关闭按钮", () => {
    render(
      <TaskDetailPanel
        task={sampleTask}
        projectName="Vada"
        onClose={() => {}}
      />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByTestId("task-detail-panel")).toBeInTheDocument();
    expect(screen.getByTestId("task-detail-title")).toHaveTextContent("写周报");
    // Header 的项目 Badge 显示 "Vada"（forceMount 后 Details Tab 中也有项目名称，改用 getAllByText）
    expect(screen.getAllByText("Vada").length).toBeGreaterThan(0);
  });

  it("无项目时显示「收件箱」", () => {
    const inboxTask: Task = { ...sampleTask, project_id: null };
    render(
      <TaskDetailPanel task={inboxTask} onClose={() => {}} />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByText("收件箱")).toBeInTheDocument();
  });

  it("关闭按钮触发 onClose", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={onClose} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("task-detail-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("编辑按钮触发 onEdit 并传递任务对象", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    render(
      <TaskDetailPanel task={sampleTask} onClose={() => {}} onEdit={onEdit} />,
      { wrapper: createWrapper() },
    );
    await user.click(screen.getByTestId("task-detail-edit"));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit.mock.calls[0][0].id).toBe("t1");
  });

  it("工作区 Tab 默认显示：描述 + 附件 + 专注启动器（番茄钟 / 自由计时）", () => {
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    // 描述在工作区 Tab 顶部
    expect(screen.getByTestId("workspace-description-text")).toHaveTextContent("本周完成 M3-C");
    expect(screen.getByTestId("attachment-panel-stub")).toBeInTheDocument();
    expect(screen.getByTestId("focus-launcher")).toBeInTheDocument();
    expect(screen.getByTestId("focus-launcher-pomodoro")).toBeInTheDocument();
    expect(screen.getByTestId("focus-launcher-free")).toBeInTheDocument();
  });

  it("评论显示在专注启动器下方（v2.30.0）", () => {
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    const launcher = screen.getByTestId("focus-launcher");
    const comments = screen.getByTestId("task-comments");
    expect(comments).toBeInTheDocument();
    // 评论节点须位于专注启动器之后
    expect(
      launcher.compareDocumentPosition(comments) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("无项目时（收件箱）显示专注启动器", () => {
    const inboxTask: Task = { ...sampleTask, project_id: null };
    render(<TaskDetailPanel task={inboxTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    // 收件箱任务也显示专注启动器
    expect(screen.getByTestId("focus-launcher")).toBeInTheDocument();
  });

  it("详情 Tab 不再显示任务描述（已移到工作区 Tab）", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    // 详情 Tab 不再有描述区块
    expect(screen.queryByTestId("task-detail-description")).toBeNull();
  });

  it("详情 Tab 状态下拉显示当前状态", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    expect(screen.getByTestId("task-status-select")).toBeInTheDocument();
  });

  it("已完成任务标题加删除线", () => {
    const doneTask: Task = { ...sampleTask, status: "done" };
    render(<TaskDetailPanel task={doneTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    expect(screen.getByTestId("task-detail-title")).toHaveClass("line-through");
  });

  it("点击专注启动器 - 番茄钟图标调用 focus_start（后端弹悬浮球）", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("focus-launcher-pomodoro"));
    expect(mockStartFocus).toHaveBeenCalledWith({ task_id: "t1", mode: "pomodoro" });
  });

  it("点击专注启动器 - 自由计时图标调用 focus_start（后端弹悬浮球）", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("focus-launcher-free"));
    expect(mockStartFocus).toHaveBeenCalledWith({ task_id: "t1", mode: "free" });
  });
});

/**
 * v2.19.0 T-3065：详情面板可编辑字段（优先级 / 开始时间 / 截止时间 / 状态文字 / 标签）
 *
 * 用户原话："点击任务，任务详情面板-详情页面中，优先级需要可以点击下拉切换、
 * 开始时间、截止时间需要可以点击修改，状态的下拉框中文字看不清楚，标签需要可以点击设置。"
 *
 * 覆盖：
 * 1. 优先级：Select 下拉存在，点击切换 → 调用 useUpdateTask.mutate({id, input:{priority}})
 * 2. 开始时间：DateTimePicker 触发器存在（testid 命名）
 * 3. 截止时间：DateTimePicker 触发器存在
 * 4. 状态下拉：文字使用 text-foreground（不再被 inline color 覆盖），可读
 * 5. 标签：无标签时显示「添加标签」按钮；点击打开下拉菜单
 * 6. 标签：有标签时显示标签徽章 + "+" 添加按钮
 * 7. 标签：下拉中点击标签 → 调用 useUpdateTask.mutate({id, input:{tag_ids}})
 */
describe("TaskDetailPanel - v2.19.0 详情字段可编辑", () => {
  beforeEach(() => {
    mockUpdateTask.mockClear();
    mockSetTaskStatus.mockClear();
    mockTagsData.length = 0;
  });

  it("1. 详情 Tab 渲染优先级下拉，切换时调用 updateTask", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    // 优先级下拉触发器存在
    const prioritySelect = screen.getByTestId("task-detail-priority-select");
    expect(prioritySelect).toBeInTheDocument();
    // 初始显示 P1 高（sampleTask.priority = 1）
    expect(within(prioritySelect).getByText("P1 高")).toBeInTheDocument();

    // 点击打开下拉
    await user.click(prioritySelect);
    // 选择 P2 中
    await user.click(screen.getByRole("option", { name: /P2 中/ }));
    expect(mockUpdateTask).toHaveBeenCalledWith({
      id: "t1",
      input: { priority: 2 },
    });
  });

  it("2. 详情 Tab 渲染开始时间 DateTimePicker 触发器", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    expect(screen.getByTestId("task-detail-started-at-trigger")).toBeInTheDocument();
  });

  it("3. 详情 Tab 渲染截止时间 DateTimePicker 触发器", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    expect(screen.getByTestId("task-detail-due-date-trigger")).toBeInTheDocument();
  });

  it("4. 状态下拉触发器中文字不被 inline color 覆盖（text-foreground 可读）", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    const trigger = screen.getByTestId("task-status-select");
    // 触发器内部含状态文字 "进行中"
    const label = within(trigger).getByText("进行中");
    // 关键：标签 span 不应设置 inline color style（之前会 setStyle color = currentColor 导致看不清）
    expect(label.style.color).toBe("");
    // 文字 span 有 text-foreground class（确保可读）
    expect(label.className).toContain("text-foreground");
  });

  it("5. 无标签时显示「添加标签」按钮，点击打开下拉", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    const addBtn = screen.getByTestId("task-detail-tag-add");
    expect(addBtn).toBeInTheDocument();
    await user.click(addBtn);
    // 下拉菜单出现（无标签时显示「暂无标签」提示）
    expect(screen.getByTestId("task-detail-tag-menu")).toBeInTheDocument();
  });

  it("6. 有标签时显示标签徽章 + 「+」添加按钮，点击打开下拉可选标签", async () => {
    // 注入标签数据
    mockTagsData.push({
      id: "tag1", name: "编程", color: "#5B5BD6", scope: "task",
      created_at: "2026-07-01T00:00:00.000Z", icon: "💻",
      parent_id: null, sort_order: 0, pinned: 0,
    });
    const taggedTask: Task = { ...sampleTask, tag_ids: ["tag1"] };
    const user = userEvent.setup();
    render(<TaskDetailPanel task={taggedTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    // 标签徽章显示
    expect(screen.getByText("编程")).toBeInTheDocument();
    // + 添加按钮也存在
    expect(screen.getByTestId("task-detail-tag-add")).toBeInTheDocument();

    // 点击 + 打开下拉
    await user.click(screen.getByTestId("task-detail-tag-add"));
    expect(screen.getByTestId("task-detail-tag-menu")).toBeInTheDocument();
  });

  it("7. 下拉中点击未选标签 → 调用 updateTask 添加该标签", async () => {
    // 注入两个标签
    mockTagsData.push(
      {
        id: "tag1", name: "编程", color: "#5B5BD6", scope: "task",
        created_at: "2026-07-01T00:00:00.000Z", icon: "💻",
        parent_id: null, sort_order: 0, pinned: 0,
      },
      {
        id: "tag2", name: "阅读", color: "#F59E0B", scope: "task",
        created_at: "2026-07-01T00:00:00.000Z", icon: "📚",
        parent_id: null, sort_order: 1, pinned: 0,
      },
    );
    // 任务当前有 tag1
    const taggedTask: Task = { ...sampleTask, tag_ids: ["tag1"] };
    const user = userEvent.setup();
    render(<TaskDetailPanel task={taggedTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    await user.click(screen.getByTestId("task-detail-tag-add"));
    // 点击「阅读」选项
    await user.click(screen.getByTestId("task-detail-tag-option-tag2"));
    expect(mockUpdateTask).toHaveBeenCalledWith({
      id: "t1",
      input: { tag_ids: ["tag1", "tag2"] },
    });
  });

  it("8. 修改开始时间 → 调用 updateTask 更新 started_at", async () => {
    // v2.19.0：fireEvent.change 在 hidden input 上不触发 React onChange
    // （React value tracker 限制），改用真实 UI 流程：trigger → day → hour/minute → confirm
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    await pickDateTime(user, "task-detail-started-at", {
      year: 2026,
      month: 8,
      day: 1,
      hour: 9,
      minute: 0,
    });
    expect(mockUpdateTask).toHaveBeenCalledWith({
      id: "t1",
      input: { started_at: "2026-08-01T09:00" },
    });
  });

  it("9. 修改截止时间 → 调用 updateTask 更新 due_date", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />, {
      wrapper: createWrapper(),
    });
    await user.click(screen.getByTestId("tab-details"));
    await pickDateTime(user, "task-detail-due-date", {
      year: 2026,
      month: 9,
      day: 1,
      hour: 17,
      minute: 0,
    });
    expect(mockUpdateTask).toHaveBeenCalledWith({
      id: "t1",
      input: { due_date: "2026-09-01T17:00" },
    });
  });
});

/**
 * v2.19.0：DateTimePicker 真实 UI 交互辅助函数
 *
 * 复用 TaskFormDialog.test.tsx 的 pickDateTime 实现：
 * 1. 点击 trigger 打开 popover
 * 2. 翻页到目标月份
 * 3. 点击日期格子
 * 4. 选择时分
 * 5. 点击「确定」按钮
 *
 * 注：fireEvent.change 在 hidden input 上不触发 React onChange
 * （React value tracker 限制），必须走真实 UI 交互。
 */
const MONTH_LABELS_TEST = [
  "一月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "十一月", "十二月",
];

async function pickDateTime(
  user: ReturnType<typeof userEvent.setup>,
  testId: string,
  opts: { year: number; month: number; day: number; hour: number; minute: number },
) {
  await user.click(screen.getByTestId(`${testId}-trigger`));
  const expectedLabel = `${opts.year} 年 ${MONTH_LABELS_TEST[opts.month - 1]}`;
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
    await user.click(screen.getByLabelText(isFuture ? "下个月" : "上个月"));
  }
  await user.click(screen.getByTestId(`${testId}-day-${opts.day}`));
  await user.selectOptions(screen.getByTestId(`${testId}-hour`), String(opts.hour));
  await user.selectOptions(screen.getByTestId(`${testId}-minute`), String(opts.minute));
  await user.click(screen.getByTestId(`${testId}-confirm`));
}
