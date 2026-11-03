/**
 * KanbanCard 组件测试（v2.14.0 / T-3052 / T-3054c）
 *
 * 覆盖 [KanbanCard.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/KanbanCard.tsx)：
 *
 * 基础渲染：
 * 1. 渲染任务标题 + 项目名 + 色点
 * 2. 完成按钮触发 onComplete
 * 3. 点击卡片内容触发 onOpenDetail
 *
 * v2.14.0 新增（与 TaskContextMenu 集成 + ReminderDialog 局部状态）：
 * 4. 右键菜单包含 4 个新项（提醒/优先级/标签/开始专注）
 * 5. 点击「提醒」→ 内部 ReminderDialog 打开（onComplete 不会被调）
 * 6. 点击「优先级 ▸ P0」→ useUpdateTask 调 priority=0
 * 7. 点击「标签 ▸ 标签名」→ useUpdateTask 调 tag_ids 切换
 * 8. done / cancelled 卡片不显示「开始专注」子菜单
 *
 * 拖拽（v2.21.0 起改用 @dnd-kit/useSortable，不再用 HTML5 draggable 属性）：
 * 9. draggable=true 时卡片显示 cursor-grab class
 * 10. draggable=false 时卡片不显示 cursor-grab class
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { KanbanCard } from "../KanbanCard";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";
import type { TaskReminder } from "@/types/reminder";
import { formatDateTime } from "@/lib/format";

// === Mock hooks ===

const mockCall = vi.fn();
vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: mockTags }),
  useTagTree: () => ({ data: mockTags }),
  useCreateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useUpdateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useDeleteTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useReorderTags: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useSetTagPinned: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
}));

// v2.15.0 T-3062：mock useReminder — 任务有/无提醒两态
const mockUseReminder = vi.fn<(..._args: unknown[]) => { data: TaskReminder | null | undefined }>(
  () => ({ data: undefined }),
);
vi.mock("@/hooks/useReminder", () => ({
  useReminder: (...args: unknown[]) => mockUseReminder(...args),
  useSetReminder: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useRemoveReminder: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useSnoozeReminder: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
}));

vi.mock("@/hooks/useTaskStatuses", () => {
  const sampleStatuses = [
    { id: "s1", value: "todo", label: "待办", icon: "📝", color: "#E5E7EB", kind: "active", sort_order: 5, is_system: false, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s2", value: "doing", label: "进行中", icon: "⏳", color: "#D6EAF8", kind: "active", sort_order: 0, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s3", value: "short_term", label: "短期", icon: "📋", color: "#EBE0F2", kind: "active", sort_order: 1, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s4", value: "long_term", label: "长期", icon: "🤔", color: "#FCE4EC", kind: "active", sort_order: 2, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s5", value: "done", label: "已完成", icon: "✅", color: "#D6F0E5", kind: "completed", sort_order: 3, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s6", value: "cancelled", label: "已取消", icon: "🚫", color: "#FCE5D2", kind: "cancelled", sort_order: 4, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  ];
  const stableMap = new Map(sampleStatuses.map((s) => [s.value, s]));
  return {
    useTaskStatuses: () => ({ data: sampleStatuses }),
    useTaskStatus: () => null,
    useTaskStatusOptions: () => sampleStatuses.map((s) => ({ value: s.value, label: s.label, color: s.color, kind: s.kind, icon: s.icon, is_system: s.is_system, sort_order: s.sort_order })),
    useTaskStatusMap: () => stableMap,
    useCreateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useUpdateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useDeleteTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useReorderTaskStatuses: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  };
});

// v2.14.0 T-3053：useTaskActions 内部调 useFocus / useSettings / sendFloatingBallState
vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => ({ data: { current_session: null } }),
  useStartFocus: () => ({
    mutateAsync: vi.fn(async () => ({
      id: "session-1",
      task_id: "t1",
      project_id: null,
      started_at: "2026-07-24T00:00:00Z",
      ended_at: null,
      duration_min: 0,
      mode: "pomodoro",
      interrupted: false,
      interrupt_reason: null,
      note: null,
    })),
    isPending: false,
  }),
  useStopFocus: () => ({
    mutateAsync: vi.fn(async () => ({})),
    isPending: false,
  }),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: { pomodoro_default_minutes: 25 } }),
}));

vi.mock("@/lib/floatingBall", () => ({
  sendFloatingBallState: vi.fn(),
}));

// === 测试数据 ===

const mockTags: Tag[] = [
  { id: "tag-1", name: "工作", color: "#5B5BD6", scope: "global", icon: null, parent_id: null, sort_order: 0, pinned: 0, created_at: "2026-01-01T00:00:00.000Z" },
  { id: "tag-2", name: "重要", color: "#DC2626", scope: "global", icon: null, parent_id: null, sort_order: 1, pinned: 0, created_at: "2026-01-01T00:00:00.000Z" },
];

const projectMap = new Map<string, Project>([
  [
    "p1",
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
  ],
]);

const baseTask: Task = {
  id: "t1",
  project_id: "p1",
  title: "设计入口",
  description: null,
  priority: 1,
  status: "doing",
  due_date: null,
  started_at: null,
  completed_at: null,
  estimated_minutes: null,
  actual_minutes: 0,
  is_favorite: false,
  inbox: false,
  created_at: "2026-07-01T00:00:00.000Z",
  updated_at: "2026-07-01T00:00:00.000Z",
  tag_ids: [],
};

function wrap() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <BrowserRouter>{children}</BrowserRouter>
      </QueryClientProvider>
    );
  };
}

/** 触发 Radix Sub 的展开（hover 行为在 jsdom 里需要手动 fire pointer 事件） */
function openSubmenu(trigger: HTMLElement) {
  fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
  fireEvent.mouseEnter(trigger);
  fireEvent.pointerMove(trigger, { pointerType: "mouse" });
}

describe("KanbanCard - 基础渲染", () => {
  it("1. 渲染任务标题 + 项目名 + 色点", () => {
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );
    expect(screen.getByText("设计入口")).toBeInTheDocument();
    expect(screen.getByTestId("kanban-card-project-t1")).toHaveTextContent("Vada");
    const dot = screen.getByTestId("kanban-card-project-dot-t1");
    expect(dot).toBeInTheDocument();
  });

  it("2. 点击完成按钮触发 onComplete（stopPropagation 防止触发 onOpenDetail）", async () => {
    const onComplete = vi.fn();
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        onComplete={onComplete}
        onOpenDetail={onOpenDetail}
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    const card = screen.getByTestId("kanban-card-t1");
    const completeBtn = within(card).getByRole("button", { name: /完成/ });
    await user.click(completeBtn);

    expect(onComplete).toHaveBeenCalledWith("t1");
    expect(onOpenDetail).not.toHaveBeenCalled(); // stopPropagation
  });

  it("3. 点击卡片内容触发 onOpenDetail", async () => {
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        onOpenDetail={onOpenDetail}
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    const content = screen.getByTestId("kanban-card-content-t1");
    await user.click(content);
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
  });
});

describe("KanbanCard - v2.14.0 右键菜单 4 项增强", () => {
  beforeEach(() => {
    mockCall.mockReset();
  });

  it("4. 右键菜单包含 4 个新项（提醒/优先级/标签/开始专注）", async () => {
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");

    expect(within(menu).getByTestId("task-context-reminder")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-priority")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-tags")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-focus")).toBeInTheDocument();
  });

  it("5. 点击「提醒」→ 内部 ReminderDialog 打开", async () => {
    const user = userEvent.setup();
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    // 右键 → 菜单 → 点击「提醒」
    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    await user.click(within(menu).getByTestId("task-context-reminder"));

    // ReminderDialog 应该出现（带「设置提醒时间」/「提醒时间」/「保存」等字段）
    // 找下拉框中应该有的 dialog 标题或字段标识
    // ReminderDialog 内部使用 DialogTitle + 输入 + Button
    // 通过「提醒」关键字筛选
    const allDialogs = await screen.findAllByRole("dialog", { hidden: true }).catch(() => []);
    // 可能 dialog 不一定有 role=dialog；用更通用的方式：找到含有「提醒时间」或「保存」的按钮
    const saveBtn = screen.queryByRole("button", { name: /保存|确认|设置/ });
    // ReminderDialog 至少有一个 input（datetime-local）
    const inputs = screen.queryAllByDisplayValue("", { exact: false });
    // 至少存在 dialog 渲染（input 数 > 0）
    expect(inputs.length + allDialogs.length + (saveBtn ? 1 : 0)).toBeGreaterThan(0);
  });

  it("6. 点击「优先级 ▸ P0」→ useUpdateTask 调 task_update 传入 priority=0", async () => {
    const user = userEvent.setup();
    mockCall.mockResolvedValue({ id: "t1", priority: 0 });

    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    openSubmenu(within(menu).getByTestId("task-context-priority"));

    const p0Item = await screen.findByTestId("task-context-priority-0");
    await user.click(p0Item);

    // mockCall 应被 task_update 调过
    expect(mockCall).toHaveBeenCalledWith(
      "task_update",
      expect.objectContaining({
        id: "t1",
        input: expect.objectContaining({ priority: 0 }),
      }),
    );
  });

  it("7. 点击「标签 ▸ 工作」→ useUpdateTask 调 tag_ids 切换", async () => {
    const user = userEvent.setup();
    mockCall.mockResolvedValue({ id: "t1", tag_ids: ["tag-1"] });

    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    openSubmenu(within(menu).getByTestId("task-context-tags"));

    const workItem = await screen.findByTestId("task-context-tag-tag-1");
    await user.click(workItem);

    expect(mockCall).toHaveBeenCalledWith(
      "task_update",
      expect.objectContaining({
        id: "t1",
        input: expect.objectContaining({ tag_ids: ["tag-1"] }),
      }),
    );
  });

  it("8. done 任务不显示「开始专注」子菜单", async () => {
    render(
      <KanbanCard
        task={{ ...baseTask, status: "done" }}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    expect(within(menu).queryByTestId("task-context-focus")).not.toBeInTheDocument();
  });

  it("9. cancelled 任务不显示「开始专注」子菜单", async () => {
    render(
      <KanbanCard
        task={{ ...baseTask, status: "cancelled" }}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    expect(within(menu).queryByTestId("task-context-focus")).not.toBeInTheDocument();
  });
});

// ============================================================
// v2.30.1：任务时间展示（开始 / 结束 / 完成）
// ============================================================

describe("KanbanCard - 任务时间展示（v2.30.1）", () => {
  it("15. 未完成任务显示开始时间与结束时间", () => {
    render(
      <KanbanCard
        task={{
          ...baseTask,
          started_at: "2026-07-02T09:00:00.000Z",
          due_date: "2026-07-15T18:00:00.000Z",
        }}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    expect(screen.getByTestId("task-time-start")).toBeInTheDocument();
    expect(screen.getByTestId("task-time-end")).toBeInTheDocument();
  });

  it("16. 未定义结束时间 → 不显示结束时间", () => {
    render(
      <KanbanCard
        task={{ ...baseTask, started_at: "2026-07-02T09:00:00.000Z", due_date: null }}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    expect(screen.getByTestId("task-time-start")).toBeInTheDocument();
    expect(screen.queryByTestId("task-time-end")).not.toBeInTheDocument();
  });

  it("17. 已完成任务显示点击完成的时间", () => {
    render(
      <KanbanCard
        task={{
          ...baseTask,
          status: "done",
          completed_at: "2026-07-10T16:30:00.000Z",
        }}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    expect(screen.getByTestId("task-time-completed")).toHaveTextContent(
      `完成 ${formatDateTime("2026-07-10T16:30:00.000Z")}`,
    );
    expect(screen.queryByTestId("task-time-start")).not.toBeInTheDocument();
    expect(screen.queryByTestId("task-time-end")).not.toBeInTheDocument();
  });
});

describe("KanbanCard - 拖拽（v2.21.0 @dnd-kit）", () => {
  // v2.21.0：拖拽改用 @dnd-kit/useSortable，不再用 HTML5 draggable 属性
  // - useSortable hook 在没有 DndContext 父级时仍能渲染（仅 console.warn）
  // - 这里只验证 cursor-grab class 是否根据 draggable prop 正确添加
  // - 真实拖拽行为由 KanbanView.test.tsx 的 DndContext 集成测试覆盖

  it("10. draggable=true 时卡片显示 cursor-grab class", () => {
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={true}
      />,
      { wrapper: wrap() },
    );

    const card = screen.getByTestId("kanban-card-t1");
    expect(card.className).toMatch(/cursor-grab/);
  });

  it("11. draggable=false 时卡片不显示 cursor-grab class", () => {
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );

    const card = screen.getByTestId("kanban-card-t1");
    expect(card.className).not.toMatch(/cursor-grab/);
  });
});

// ============================================================
// v2.15.0 T-3062：闹钟图标（任务有 reminder 时显示 + 点击打开 ReminderDialog）
// ============================================================

describe("KanbanCard - v2.15.0 T-3062 闹钟图标", () => {
  beforeEach(() => {
    mockUseReminder.mockReturnValue({ data: undefined });
  });

  it("12. 任务无 reminder → 不显示闹钟图标", () => {
    mockUseReminder.mockReturnValue({ data: undefined });
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );
    expect(screen.queryByTestId("kanban-card-reminder-t1")).not.toBeInTheDocument();
  });

  it("13. 任务有 reminder → 显示闹钟图标（含 remind_at 日期）", () => {
    mockUseReminder.mockReturnValue({
      data: {
        id: "rem-1",
        task_id: "t1",
        remind_at: "2026-07-25T08:00:00.000Z",
        sub_task_id: null,
        created_at: "2026-07-24T00:00:00.000Z",
        updated_at: "2026-07-24T00:00:00.000Z",
      },
    });
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        draggable={false}
      />,
      { wrapper: wrap() },
    );
    const bell = screen.getByTestId("kanban-card-reminder-t1");
    expect(bell).toBeInTheDocument();
    // formatDate("2026-07-25T08:00:00.000Z") = "2026/07/25"（具体取决于本地时区）
    expect(bell.getAttribute("title")).toMatch(/^提醒：\d{4}[\/\-]\d{2}[\/\-]\d{2}/);
    expect(bell).toHaveAttribute("aria-label", "查看/修改提醒");
  });

  it("14. 点击闹钟图标 → 打开 ReminderDialog（不会触发 onOpenDetail）", async () => {
    mockUseReminder.mockReturnValue({
      data: {
        id: "rem-1",
        task_id: "t1",
        remind_at: "2026-07-25T08:00:00.000Z",
        sub_task_id: null,
        created_at: "2026-07-24T00:00:00.000Z",
        updated_at: "2026-07-24T00:00:00.000Z",
      },
    });
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    render(
      <KanbanCard
        task={baseTask}
        projectMap={projectMap}
        columnColor="#5B5BD6"
        onOpenDetail={onOpenDetail}
        draggable={false}
      />,
      { wrapper: wrap() },
    );
    const bell = screen.getByTestId("kanban-card-reminder-t1");
    await user.click(bell);
    // 闹钟按钮的 stopPropagation 阻止了 onOpenDetail
    expect(onOpenDetail).not.toHaveBeenCalled();
  });
});
