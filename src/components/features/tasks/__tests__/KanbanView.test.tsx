/**
 * KanbanView 组件测试
 *
 * 覆盖：
 * - 默认渲染 4 个列：待办 / 进行中 / 已完成 / 已取消
 * - 任务按 status 分到对应列
 * - 卡片展示所属项目名 + 色点（T-1059，v2.6.11）
 * - 已完成 / 已取消 卡片标题 line-through + 灰色（T-1059）
 * - 卡片右键菜单触发（编辑 / 复制 / 置顶 / 移动 / 删除）（T-1058，T-1059）
 * - 点击任务回调触发
 * - 空状态时显示"无任务"
 * - 拖拽卡片到不同列触发 onMoveStatus
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { KanbanView } from "../KanbanView";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";

// v2.14.0 T-3054d：mock tauri.call（用于验证右键菜单的 task_update IPC 调用）
const mockCall = vi.fn();
vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

// v2.6.23 T-1077.6：mock 标签 hooks（KanbanCard 内部用 useTags + useNavigate 渲染 TagBadgeList）
vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: [] }),
  useTagTree: () => ({ data: [] }),
  useCreateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useUpdateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useDeleteTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useReorderTags: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useSetTagPinned: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
}));

// v2.6.20：mock 任务状态字典（默认 5 个：进行中/短期/长期/已完成/已取消）
// v2.6.22（T-1073）：颜色升级为"淡淡"浅色系（与 STANDARD_STATUS_FALLBACK 保持一致）
//   包含 1 个自定义状态 "todo"（待办），用于验证自定义列换行
// 注意：mock 返回**稳定引用**的数组 / Map，避免 useMemo 依赖变化触发无限重渲染。
vi.mock("@/hooks/useTaskStatuses", () => {
  const sampleStatuses = [
    { id: "s1", value: "todo", label: "待办", icon: "📝", color: "#E5E7EB", kind: "active", sort_order: 5, is_system: false, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s2", value: "doing", label: "进行中", icon: "⏳", color: "#D6EAF8", kind: "active", sort_order: 0, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s3", value: "short_term", label: "短期", icon: "📋", color: "#EBE0F2", kind: "active", sort_order: 1, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s4", value: "long_term", label: "长期", icon: "🤔", color: "#FCE4EC", kind: "active", sort_order: 2, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s5", value: "done", label: "已完成", icon: "✅", color: "#D6F0E5", kind: "completed", sort_order: 3, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s6", value: "cancelled", label: "已取消", icon: "🚫", color: "#FCE5D2", kind: "cancelled", sort_order: 4, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  ];
  const stableOptions = sampleStatuses.map((s) => ({
    value: s.value, label: s.label, color: s.color, kind: s.kind, icon: s.icon, is_system: s.is_system, sort_order: s.sort_order,
  }));
  const stableMap = new Map(sampleStatuses.map((s) => [s.value, s]));
  return {
    useTaskStatuses: () => ({ data: sampleStatuses }),
    useTaskStatus: () => null,
    useTaskStatusOptions: () => stableOptions,
    useTaskStatusMap: () => stableMap,
    useCreateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useUpdateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useDeleteTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
    useReorderTaskStatuses: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  };
});

/**
 * 为所有 render 提供 QueryClientProvider + BrowserRouter
 * v2.6.23 T-1077.6：KanbanCard 内部用 useTags + useNavigate 渲染 TagBadgeList，
 * 必须包 BrowserRouter 才能用 useNavigate；同时 mock useTags 避免真实 IPC 调用。
 */
function createWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <BrowserRouter>{children}</BrowserRouter>
      </QueryClientProvider>
    );
  };
}

const baseTask: Task = {
  id: "t1",
  project_id: "p1",
  title: "设计入口",
  description: null,
  priority: 1,
  status: "todo",
  due_date: "2026-07-15T00:00:00.000Z",
  started_at: null,
  completed_at: null,
  estimated_minutes: null,
  actual_minutes: 0,
  is_favorite: false,
  inbox: false,
  created_at: "2026-07-08T00:00:00.000Z",
  updated_at: "2026-07-08T00:00:00.000Z",
  tag_ids: [],
};

const sample: Task[] = [
  { ...baseTask, id: "t1", status: "todo", title: "任务1-待办" },
  { ...baseTask, id: "t2", status: "todo", title: "任务2-待办" },
  { ...baseTask, id: "t3", status: "doing", title: "任务3-进行中" },
  { ...baseTask, id: "t4", status: "done", title: "任务4-已完成" },
  { ...baseTask, id: "t5", status: "cancelled", title: "任务5-已取消" },
  // 收件箱任务（project_id=null + inbox=true）— T-1059
  { ...baseTask, id: "t6", project_id: null, inbox: true, status: "todo", title: "收件箱任务" },
];

// 测试用项目列表（v2.6.11，T-1059 看板要展示项目名）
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
  {
    id: "p2",
    name: "Sponge",
    code: "SPG",
    type: "sponge",
    phase: "scheme",
    client: null,
    start_date: null,
    end_date: null,
    status: "active",
    archived_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    notes: null,
    folder_path: "D:/VadaData/Sponge",
    color: "#F59E0B",
  },
];

describe("KanbanView", () => {
  // v2.6.21 T-1072：每次测试前清空 localStorage，避免上一次的折叠状态污染本次
  beforeEach(() => {
    if (typeof window !== "undefined") {
      window.localStorage.clear();
    }
  });

  it("渲染 5 个列标题（v2.6.22：默认窗口下隐藏已取消，自定义 todo 列追加）", () => {
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });
    // v2.6.22 T-1073：jsdom 容器宽度默认为 0 < 1500 → 隐藏"已取消"，
    // 标准 5 - 1 + 1 自定义 todo = 5 个列
    expect(screen.getByText("待办")).toBeInTheDocument();
    expect(screen.getByText("进行中")).toBeInTheDocument();
    expect(screen.getByText("短期")).toBeInTheDocument();
    expect(screen.getByText("长期")).toBeInTheDocument();
    expect(screen.getByText("已完成")).toBeInTheDocument();
    // 已取消默认窗口下不渲染
    expect(screen.queryByText("已取消")).not.toBeInTheDocument();
  });

  it("把任务按 status 分发到对应列", () => {
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });
    // 待办列：3 个（t1, t2, t6）
    const todoCol = screen.getByTestId("kanban-col-todo");
    expect(within(todoCol).getByText("任务1-待办")).toBeInTheDocument();
    expect(within(todoCol).getByText("任务2-待办")).toBeInTheDocument();
    expect(within(todoCol).getByText("3")).toBeInTheDocument();

    // 进行中：2 个
    // v2.6.22 T-1073：jsdom 默认窗口宽度=0 < 1500 → "已取消"列被隐藏，
    // t5 (status=cancelled) 在 bucketize() 兜底到第一个可见列 doing。
    // 这是 pre-existing 设计行为（兼容未知 status），与本次 v2.6.23 标签功能无关。
    const doingCol = screen.getByTestId("kanban-col-doing");
    expect(within(doingCol).getByText("任务3-进行中")).toBeInTheDocument();
    expect(within(doingCol).getByText("2")).toBeInTheDocument();

    // 已完成：1 个
    const doneCol = screen.getByTestId("kanban-col-done");
    expect(within(doneCol).getByText("任务4-已完成")).toBeInTheDocument();
  });

  it("点击'完成'按钮触发 onComplete", async () => {
    const onComplete = vi.fn();
    const user = userEvent.setup();
    render(
      <KanbanView
        tasks={sample}
        projects={sampleProjects}
        onComplete={onComplete}
      />,
      { wrapper: createWrapper() },
    );

    // 找到任务1-待办 的完成按钮
    const card1 = screen.getByTestId("kanban-card-t1");
    const completeBtn = within(card1).getByRole("button", { name: /完成/ });
    await user.click(completeBtn);

    expect(onComplete).toHaveBeenCalledWith("t1");
  });

  it("点击卡片触发 onOpenDetail", async () => {
    const onOpenDetail = vi.fn();
    const onEdit = vi.fn();
    const user = userEvent.setup();
    render(
      <KanbanView
        tasks={sample}
        projects={sampleProjects}
        onEdit={onEdit}
        onOpenDetail={onOpenDetail}
      />,
      { wrapper: createWrapper() },
    );

    const card = screen.getByTestId("kanban-card-t1");
    await user.click(within(card).getByText("任务1-待办"));

    expect(onOpenDetail).toHaveBeenCalledWith("t1");
    // 编辑应该不被触发
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("空状态显示占位文字（v2.6.22：默认窗口下不渲染已取消）", () => {
    render(<KanbanView tasks={[]} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });
    // v2.6.22 T-1073：默认窗口宽度 < 1500，隐藏"已取消"；剩余 4 标准 + 1 自定义 = 5 列
    const cols = ["doing", "short_term", "long_term", "done", "todo"];
    for (const c of cols) {
      expect(screen.getByTestId(`kanban-col-${c}`)).toBeInTheDocument();
    }
    // 已取消列不渲染
    expect(screen.queryByTestId("kanban-col-cancelled")).not.toBeInTheDocument();
    expect(screen.getAllByText("暂无").length).toBeGreaterThan(0);
  });

  // v2.21.0：拖拽改用 @dnd-kit/useSortable，HTML5 dragStart/drop 事件不再触发
  // - 同列内拖拽排序（sort_order）+ 跨列拖拽改 status 都由 DndContext onDragEnd 处理
  // - jsdom 无法模拟 @dnd-kit 的 PointerSensor 真实拖拽流程（需 DndContext dispatch）
  // - 这里改为验证 DndContext + SortableContext 已正确挂载（结构性断言）
  it("v2.21.0：渲染 DndContext 包裹看板（onMoveStatus 传入时卡片可拖拽）", () => {
    const onMoveStatus = vi.fn();
    render(
      <KanbanView
        tasks={sample}
        projects={sampleProjects}
        onMoveStatus={onMoveStatus}
      />,
      { wrapper: createWrapper() },
    );

    // 卡片存在 + 显示 cursor-grab（draggable=true 标记）
    const card = screen.getByTestId("kanban-card-t1");
    expect(card.className).toMatch(/cursor-grab/);
  });

  it("未传 onMoveStatus 时卡片不可拖拽（不显示 cursor-grab）", () => {
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });
    const card = screen.getByTestId("kanban-card-t1");
    // v2.21.0：draggable=false 时 cursor-grab class 不添加
    expect(card.className).not.toMatch(/cursor-grab/);
  });

  // ────────────── T-1059（v2.6.11）新增断言 ──────────────

  it("卡片显示所属项目名 + 色点（T-1059）", () => {
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });
    // t1 / t2 / t3 都在项目 p1（Vada）下
    expect(screen.getByTestId("kanban-card-project-t1")).toHaveTextContent("Vada");
    expect(screen.getByTestId("kanban-card-project-t3")).toHaveTextContent("Vada");
    // t6 在收件箱
    expect(screen.getByTestId("kanban-card-project-t6")).toHaveTextContent("收件箱");
    // 项目色点存在
    const dot1 = screen.getByTestId("kanban-card-project-dot-t1");
    expect(dot1).toBeInTheDocument();
    // 颜色取自 project.color
    expect(dot1.style.backgroundColor).toBe("rgb(91, 91, 214)"); // #5B5BD6
  });

  it("已完成 / 已取消 卡片标题 line-through + 灰色（T-1059）", () => {
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });
    // t4 已完成
    const t4Card = screen.getByTestId("kanban-card-t4");
    const t4Title = within(t4Card).getByText("任务4-已完成");
    expect(t4Title.className).toMatch(/line-through/);
    expect(t4Title.className).toMatch(/text-muted-foreground/);
    // t5 已取消
    const t5Card = screen.getByTestId("kanban-card-t5");
    const t5Title = within(t5Card).getByText("任务5-已取消");
    expect(t5Title.className).toMatch(/line-through/);
    // 活跃任务不应有 line-through
    const t1Card = screen.getByTestId("kanban-card-t1");
    const t1Title = within(t1Card).getByText("任务1-待办");
    expect(t1Title.className).not.toMatch(/line-through/);
  });

  it("卡片右键触发右键菜单（编辑/复制/置顶/移动/删除 5 项）（T-1058, T-1059）", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onMove = vi.fn();
    const user = userEvent.setup();
    render(
      <KanbanView
        tasks={sample}
        projects={sampleProjects}
        onEdit={onEdit}
        onDelete={onDelete}
        onMove={onMove}
      />,
      { wrapper: createWrapper() },
    );

    // 右键点击 t1 卡片内容
    const cardContent = screen.getByTestId("kanban-card-content-t1");
    fireEvent.contextMenu(cardContent, { clientX: 100, clientY: 200 });

    // 菜单出现 + 5 个项目
    const menu = await screen.findByTestId("task-context-menu");
    expect(menu).toBeInTheDocument();
    expect(within(menu).getByText("编辑")).toBeInTheDocument();
    expect(within(menu).getByText("复制")).toBeInTheDocument();
    expect(within(menu).getByText("置顶")).toBeInTheDocument();
    expect(within(menu).getByText("移动")).toBeInTheDocument();
    expect(within(menu).getByText("删除")).toBeInTheDocument();

    // 点击「编辑」→ onEdit 被调用
    await user.click(within(menu).getByText("编辑"));
    expect(onEdit).toHaveBeenCalledWith("t1");

    // 重新打开菜单，点击「删除」
    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 110,
      clientY: 210,
    });
    const menu2 = await screen.findByTestId("task-context-menu");
    await user.click(within(menu2).getByText("删除"));
    expect(onDelete).toHaveBeenCalledWith("t1");
  });

  // ────────────── T-3050（v2.14.0）右键菜单 4 项增强 ──────────────

  it("右键菜单包含 v2.14.0 新增的 4 个子菜单（提醒/优先级/标签/开始专注）", async () => {
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });

    const cardContent = screen.getByTestId("kanban-card-content-t1");
    fireEvent.contextMenu(cardContent, { clientX: 100, clientY: 200 });
    const menu = await screen.findByTestId("task-context-menu");

    expect(within(menu).getByTestId("task-context-reminder")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-priority")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-tags")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-focus")).toBeInTheDocument();
  });

  it("点击「提醒」→ 卡片内部打开 ReminderDialog", async () => {
    const user = userEvent.setup();
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });

    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    await user.click(within(menu).getByTestId("task-context-reminder"));

    // ReminderDialog 打开后应至少出现 1 个 datetime-local input 或 dialog
    const inputs = screen.queryAllByDisplayValue("", { exact: false });
    const dialogs = screen.queryAllByRole("dialog", { hidden: true });
    expect(inputs.length + dialogs.length).toBeGreaterThan(0);
  });

  it("点击「优先级 ▸ P0」→ 调 task_update 传入 priority=0", async () => {
    const user = userEvent.setup();
    // 复用顶层 mockCall（通过 vi.mock @/lib/tauri 暴露的 mockCall 引用）
    mockCall.mockResolvedValue({ id: "t1", priority: 0 });
    mockCall.mockClear();

    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });

    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t1"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    // 展开优先级子菜单
    fireEvent.pointerEnter(within(menu).getByTestId("task-context-priority"), {
      pointerType: "mouse",
    });
    fireEvent.mouseEnter(within(menu).getByTestId("task-context-priority"));
    fireEvent.pointerMove(within(menu).getByTestId("task-context-priority"), {
      pointerType: "mouse",
    });

    const p0 = await screen.findByTestId("task-context-priority-0");
    await user.click(p0);

    expect(mockCall).toHaveBeenCalledWith(
      "task_update",
      expect.objectContaining({
        id: "t1",
        input: expect.objectContaining({ priority: 0 }),
      }),
    );
  });

  it("done 卡片不显示「开始专注」子菜单", async () => {
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });

    // t4 是 done 状态
    fireEvent.contextMenu(screen.getByTestId("kanban-card-content-t4"), {
      clientX: 100,
      clientY: 200,
    });
    const menu = await screen.findByTestId("task-context-menu");
    expect(within(menu).queryByTestId("task-context-focus")).not.toBeInTheDocument();
    // 但其他 3 个仍然存在
    expect(within(menu).getByTestId("task-context-reminder")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-priority")).toBeInTheDocument();
    expect(within(menu).getByTestId("task-context-tags")).toBeInTheDocument();
  });

  // ────────────── T-1072（v2.6.21）新增断言 ──────────────

  it("v2.38.1：列头部系统状态统一 Lucide 图标（非动森主题）", () => {
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });
    for (const v of ["doing", "short_term", "long_term", "done"]) {
      const icon = screen.getByTestId(`kanban-col-icon-${v}`);
      expect(icon.querySelector("svg")).not.toBeNull();
    }
    render(
      <KanbanView tasks={sample} projects={sampleProjects} filterStatus="cancelled" />,
      { wrapper: createWrapper() },
    );
    expect(
      screen.getByTestId("kanban-col-icon-cancelled").querySelector("svg"),
    ).not.toBeNull();
  });

  it("v2.38.1：动森主题保留专属 Emoji 状态图标", () => {
    document.documentElement.classList.add("theme-animal-island");
    try {
      render(<KanbanView tasks={sample} projects={sampleProjects} />, {
        wrapper: createWrapper(),
      });
      expect(screen.getByTestId("kanban-col-icon-doing")).toHaveTextContent("⏳");
    } finally {
      document.documentElement.classList.remove("theme-animal-island");
    }
  });

  // v2.6.22 T-1073：核心新功能 - 宽度阈值控制"已取消"列显示
  it("filterStatus=cancelled 时强制显示已取消列（T-1073）", () => {
    render(
      <KanbanView tasks={sample} projects={sampleProjects} filterStatus="cancelled" />,
      { wrapper: createWrapper() },
    );
    // 即便 jsdom 宽度 = 0 < 1500，filterStatus 模式下也强制显示"已取消"列
    expect(screen.getByTestId("kanban-col-cancelled")).toBeInTheDocument();
    expect(
      screen.getByTestId("kanban-col-icon-cancelled").querySelector("svg"),
    ).not.toBeNull();
    // 其他列不渲染
    expect(screen.queryByTestId("kanban-col-doing")).not.toBeInTheDocument();
    expect(screen.queryByTestId("kanban-col-done")).not.toBeInTheDocument();
  });

  it("点击列头部可折叠/展开该列任务（T-1072）", async () => {
    const user = userEvent.setup();
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });

    // 默认展开：能看到 t1 卡片
    expect(screen.getByTestId("kanban-card-t1")).toBeInTheDocument();
    // v2.6.22 T-1073：点击 todo 列头部按钮（折叠 todo 列）
    //   bug 修复：之前 click 事件冒泡到列头 draggable 容器，触发其他列也跟着折叠
    await user.click(screen.getByTestId("kanban-col-header-btn-todo"));
    // 折叠后该列卡片消失
    expect(screen.queryByTestId("kanban-card-t1")).not.toBeInTheDocument();
    // 再次点击（展开）
    await user.click(screen.getByTestId("kanban-col-header-btn-todo"));
    // 卡片恢复
    expect(screen.getByTestId("kanban-card-t1")).toBeInTheDocument();
  });

  // v2.6.22 T-1073：核心 bug 修复回归测试
  it("点击短期列折叠不影响其他列（T-1073 bug 修复）", async () => {
    const user = userEvent.setup();
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });

    // 默认全部展开
    expect(screen.getByTestId("kanban-card-t1")).toBeInTheDocument(); // todo
    expect(screen.getByTestId("kanban-card-t3")).toBeInTheDocument(); // doing
    expect(screen.getByTestId("kanban-card-t4")).toBeInTheDocument(); // done

    // 点击 short_term 列头部（短期列在 mock 里没有任务，但需验证其他列不受影响）
    await user.click(screen.getByTestId("kanban-col-header-btn-short_term"));

    // 其他列任务仍然显示
    expect(screen.getByTestId("kanban-card-t1")).toBeInTheDocument(); // todo 仍展开
    expect(screen.getByTestId("kanban-card-t3")).toBeInTheDocument(); // doing 仍展开
    expect(screen.getByTestId("kanban-card-t4")).toBeInTheDocument(); // done 仍展开
  });

  it("折叠列后 aria-expanded 切换（T-1072，v2.6.22：aria 在 button 上）", async () => {
    const user = userEvent.setup();
    render(<KanbanView tasks={sample} projects={sampleProjects} />, {
      wrapper: createWrapper(),
    });

    // 默认展开
    const headerBtn = screen.getByTestId("kanban-col-header-btn-doing");
    expect(headerBtn).toHaveAttribute("aria-expanded", "true");
    // 点击折叠
    await user.click(headerBtn);
    expect(headerBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("filterStatus 传入时只显示该状态列（T-1072）", () => {
    render(
      <KanbanView
        tasks={sample}
        projects={sampleProjects}
        filterStatus="doing"
      />,
      { wrapper: createWrapper() },
    );

    // 只显示 doing 列
    expect(screen.getByTestId("kanban-col-doing")).toBeInTheDocument();
    // 其他列不再渲染
    expect(screen.queryByTestId("kanban-col-todo")).not.toBeInTheDocument();
    expect(screen.queryByTestId("kanban-col-short_term")).not.toBeInTheDocument();
    expect(screen.queryByTestId("kanban-col-long_term")).not.toBeInTheDocument();
    expect(screen.queryByTestId("kanban-col-done")).not.toBeInTheDocument();
    expect(screen.queryByTestId("kanban-col-cancelled")).not.toBeInTheDocument();
  });

  it("filterStatus 不影响 doing 列内的任务渲染（T-1072）", () => {
    render(
      <KanbanView
        tasks={sample}
        projects={sampleProjects}
        filterStatus="doing"
      />,
      { wrapper: createWrapper() },
    );

    // doing 列有 t3（任务3-进行中）
    const doingCol = screen.getByTestId("kanban-col-doing");
    expect(within(doingCol).getByText("任务3-进行中")).toBeInTheDocument();
  });

  it("filterStatus 为空时显示所有列（T-1072）", () => {
    render(
      <KanbanView tasks={sample} projects={sampleProjects} />,
      { wrapper: createWrapper() },
    );

    expect(screen.getByTestId("kanban-col-todo")).toBeInTheDocument();
    expect(screen.getByTestId("kanban-col-doing")).toBeInTheDocument();
    expect(screen.getByTestId("kanban-col-short_term")).toBeInTheDocument();
    expect(screen.getByTestId("kanban-col-long_term")).toBeInTheDocument();
    expect(screen.getByTestId("kanban-col-done")).toBeInTheDocument();
    // v2.6.22 T-1073：jsdom 默认窗口宽度=0 < 1500 → "已取消"列被隐藏。
    // 已取消列在 filterStatus="cancelled" 时强制显示（见上一用例）；
    // pre-existing，与本次 v2.6.23 标签功能无关。
    expect(screen.queryByTestId("kanban-col-cancelled")).not.toBeInTheDocument();
  });
});
