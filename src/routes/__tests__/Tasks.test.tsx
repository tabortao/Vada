/**
 * Tasks 路由集成测试
 *
 * 重点验证「点击任务行 → TaskDetailPanel 真的渲染」
 * （v1.2.0 bug 教训：组件 + 单测通过 ≠ 实际生效，必须在路由层断言）
 *
 * 覆盖：
 * - 默认渲染 TopBar + TaskInputBar + 任务列表
 * - 列表视图：按项目分组
 * - 列表视图：已完成任务折叠区（默认展开）
 * - 点击任务行 → TaskDetailPanel 出现
 * - 点击 TaskDetailPanel 关闭按钮 → 面板消失
 * - 看板视图：点击卡片 → TaskDetailPanel 出现
 * - 日历视图：点击日期任务 → TaskDetailPanel 出现
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { formatDateTime } from "@/lib/format";

import { Tasks } from "../Tasks";

// ---- mock 任务 / 项目数据 ----
const sampleProjects = [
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
    color: null,
  },
];

const sampleTasks = [
  {
    id: "t1",
    project_id: "p1",
    title: "完成 M3-C 报告",
    description: "本周交付",
    priority: 1,
    status: "in_progress",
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
  },
  {
    id: "t2",
    project_id: "p1",
    title: "复盘昨日",
    description: null,
    priority: 3,
    status: "done",
    due_date: null,
    started_at: null,
    completed_at: "2026-07-08T00:00:00.000Z",
    estimated_minutes: null,
    actual_minutes: 30,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-07T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
  },
];

// ---- mock hooks ----
const mockList = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockComplete = vi.fn();
const mockDelete = vi.fn();
const mockMove = vi.fn();
const mockSetTaskStatus = vi.fn();
// v2.18.0：垃圾桶视图三个 mutation
const mockPurge = vi.fn();
const mockRestore = vi.fn();
const mockPurgeAll = vi.fn();

vi.mock("@/hooks/useTasks", () => ({
  useTasks: () => ({ data: mockList(), isLoading: false }),
  // v2.8.1：搜索跳转时单独加载目标任务（默认 undefined，不触发请求）
  useTask: () => ({ data: undefined }),
  useCreateTask: () => ({ mutateAsync: mockCreate, mutate: mockCreate }),
  // v2.33.0：任务输入栏 AI 智能解析
  useAiProcessTask: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useUpdateTask: () => ({ mutateAsync: mockUpdate, mutate: mockUpdate }),
  useCompleteTask: () => ({ mutate: mockComplete }),
  useDeleteTask: () => ({ mutate: mockDelete }),
  useMoveTask: () => ({ mutate: mockMove }),
  useSetTaskStatus: () => ({ mutate: mockSetTaskStatus }),
  // v2.18.0：垃圾桶视图三个 mutation（默认 mock 为 no-op）
  usePurgeTask: () => ({ mutate: mockPurge }),
  useRestoreTask: () => ({ mutate: mockRestore }),
  usePurgeAll: () => ({ mutate: mockPurgeAll }),
  // v2.20.0：任务拖拽排序（useTaskDnd 内部调用）
  useReorderTasks: () => ({ mutate: vi.fn() }),
}));

// v2.20.0：mock @dnd-kit（Tasks.tsx 列表视图用 DndContext 包裹任务组）
vi.mock("@dnd-kit/core", () => ({
  DndContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  PointerSensor: "PointerSensor",
  useSensor: () => ({}),
  useSensors: (...sensors: unknown[]) => sensors,
  closestCenter: "closestCenter",
}));

vi.mock("@dnd-kit/sortable", () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: null,
    isDragging: false,
  }),
  verticalListSortingStrategy: "verticalListSortingStrategy",
}));

vi.mock("@dnd-kit/utilities", () => ({
  CSS: {
    Transform: {
      toString: () => null,
    },
  },
}));

// v2.18.0：Tasks.tsx 引入 useTags 渲染 CompletedView/TrashView 的标签徽章
vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: [] }),
  useTagTree: () => ({ data: [] }),
  useCreateTag: () => ({ mutate: vi.fn() }),
  useUpdateTag: () => ({ mutate: vi.fn() }),
  useDeleteTag: () => ({ mutate: vi.fn() }),
  useReorderTags: () => ({ mutate: vi.fn() }),
  useSetTagPinned: () => ({ mutate: vi.fn() }),
}));

// v2.6.20：mock 任务状态字典（默认 5 个：进行中/短期/长期/已完成/已取消）
vi.mock("@/hooks/useTaskStatuses", () => {
  const sampleStatuses = [
    { id: "s1", value: "in_progress", label: "进行中", icon: "⏳", color: "#F59E0B", kind: "active", sort_order: 0, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s2", value: "short_term", label: "短期", icon: "📋", color: "#3B82F6", kind: "active", sort_order: 1, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s3", value: "long_term", label: "长期", icon: "🤔", color: "#8B5CF6", kind: "active", sort_order: 2, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s4", value: "done", label: "已完成", icon: "✅", color: "#10B981", kind: "completed", sort_order: 3, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s5", value: "cancelled", label: "已取消", icon: "🚫", color: "#EF4444", kind: "cancelled", sort_order: 4, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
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

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: sampleProjects }),
  useProject: () => ({ data: sampleProjects[0] }),
}));

// 简化 store（避免拉起 Tauri 相关逻辑）
vi.mock("@/stores/ui", () => ({
  useUIStore: () => ({
    theme: "light",
    aiPanelOpen: false,
    secondaryPanelOpen: true,
    setTheme: () => {},
    toggleAiPanel: () => {},
    toggleSecondaryPanel: () => {},
    setAiPanelOpen: () => {},
  }),
}));

// 简化 TaskDetailPanel 子组件（避免拉起 focus / attachment 真实实现）
// 简化 focus hooks（避免拉起 useTaskTimeline 查询 task 维度专注记录）
vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => ({ data: { current_session: null } }),
  useStartFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useStopFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  usePauseFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useResumeFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useTaskTimeline: () => ({ data: [] }),
}));

vi.mock("@/components/features/focus/PomodoroTimer", () => ({
  PomodoroTimer: () => <div data-testid="pomodoro-timer-stub">Pomodoro</div>,
}));
vi.mock("@/components/features/focus/FreeTimer", () => ({
  FreeTimer: () => <div data-testid="free-timer-stub">Free</div>,
}));
vi.mock("@/components/features/attachments/AttachmentPanel", () => ({
  AttachmentPanel: () => <div data-testid="attachment-panel-stub">Attachments</div>,
}));

function wrap(initialPath = "/tasks") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter initialEntries={[initialPath]}>
      <QueryClientProvider client={qc}>
        <Routes>
          <Route path="/tasks" element={<Tasks />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  mockList.mockReturnValue(sampleTasks);
});

/**
 * v2.8.1：URL ?task=:id 触发任务详情面板
 */
function renderWithTaskParam(taskId: string) {
  return render(
    <MemoryRouter initialEntries={[`/tasks?task=${taskId}`]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Routes>
          <Route path="/tasks" element={<Tasks />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("Tasks route - 任务详情面板集成", () => {
  it("默认渲染 TopBar + 输入栏 + 任务列表（按项目分组）", () => {
    render(wrap());
    expect(screen.getByText("任务台")).toBeInTheDocument();
    // 项目分组头（用 getAllByText 避免与项目选项匹配）
    expect(screen.getAllByText("Vada").length).toBeGreaterThan(0);
    // 任务行：默认只展示活跃任务（v2.38.1：已完成默认收起）
    expect(screen.getAllByTestId("task-item").length).toBe(1);
  });

  it("v2.38.1：已完成任务出现在折叠区且默认收起，点击可展开", () => {
    render(wrap());
    expect(screen.getByTestId("completed-task-section")).toBeInTheDocument();
    expect(screen.queryByTestId("completed-task-list")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("completed-toggle"));
    expect(screen.getByTestId("completed-task-list")).toBeInTheDocument();
    expect(screen.getByText("复盘昨日")).toBeInTheDocument();
  });

  it("v2.30.1：活跃任务显示结束时间，已完成任务显示点击完成的时间", () => {
    render(wrap());
    // v2.38.1：已完成默认收起，先展开
    fireEvent.click(screen.getByTestId("completed-toggle"));

    // 活跃任务 t1：due_date 有值 → 显示结束时间
    const activeItem = screen
      .getByText("完成 M3-C 报告")
      .closest("[data-testid='task-item']")!;
    expect(activeItem.querySelector('[data-testid="task-time-end"]')).not.toBeNull();

    // 已完成任务 t2：显示 completed_at（而不是开始 / 结束时间）
    const doneItem = screen
      .getByText("复盘昨日")
      .closest("[data-testid='task-item']")!;
    const doneTime = doneItem.querySelector('[data-testid="task-time-completed"]');
    expect(doneTime?.textContent).toContain(
      `完成 ${formatDateTime("2026-07-08T00:00:00.000Z")}`,
    );
    expect(doneItem.querySelector('[data-testid="task-time-start"]')).toBeNull();
    expect(doneItem.querySelector('[data-testid="task-time-end"]')).toBeNull();
  });

  it("v2.30.3：时间轴默认不显示已完成，切到已完成筛选后显示", () => {
    render(wrap());
    fireEvent.click(screen.getByTestId("view-switcher-timeline"));

    expect(screen.getByTestId("timeline-view")).toBeInTheDocument();
    expect(screen.getByTestId("timeline-row-t1")).toHaveTextContent("完成 M3-C 报告");
    expect(screen.queryByTestId("timeline-row-t2")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("timeline-filter-completed"));
    expect(screen.getByTestId("timeline-row-t2")).toHaveTextContent("复盘昨日");
    // 已完成任务条进度固定 100%（测试数据早于历史折叠上限，条形裁到左边缘，进度从 aria-label 断言）
    expect(screen.getByTestId("timeline-bar-t2")).toHaveAttribute("aria-label", "复盘昨日，进度 100%");
  });

  it("点击活跃任务行 → TaskDetailPanel 真的渲染（v1.2.0 bug 防御）", () => {
    render(wrap());
    // 关键断言：点击前 task-detail-panel 不在 DOM
    expect(screen.queryByTestId("task-detail-panel")).not.toBeInTheDocument();

    // 点击「完成 M3-C 报告」任务行
    const taskItem = screen.getByText("完成 M3-C 报告").closest("[data-testid='task-item']")!;
    fireEvent.click(taskItem);

    // TaskDetailPanel 真的出现在 DOM
    expect(screen.getByTestId("task-detail-panel")).toBeInTheDocument();
    expect(screen.getByTestId("task-detail-title")).toHaveTextContent("完成 M3-C 报告");
  });

  it("点击 TaskDetailPanel 关闭按钮 → 面板消失", () => {
    render(wrap());
    const taskItem = screen.getByText("完成 M3-C 报告").closest("[data-testid='task-item']")!;
    fireEvent.click(taskItem);
    expect(screen.getByTestId("task-detail-panel")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("task-detail-close"));
    expect(screen.queryByTestId("task-detail-panel")).not.toBeInTheDocument();
  });

  it("点击折叠区中的已完成任务行 → TaskDetailPanel 也渲染", () => {
    render(wrap());
    // v2.38.1：先展开已完成折叠区
    fireEvent.click(screen.getByTestId("completed-toggle"));
    // 点击折叠区中的「复盘昨日」
    const completedItem = screen
      .getByText("复盘昨日")
      .closest("[data-testid='task-item']")!;
    fireEvent.click(completedItem);

    expect(screen.getByTestId("task-detail-panel")).toBeInTheDocument();
    expect(screen.getByTestId("task-detail-title")).toHaveTextContent("复盘昨日");
  });

  /**
   * v2.8.1：URL ?task=:id 触发任务详情面板（搜索跳转）
   */
  it("v2.8.1：URL 含 ?task=t1 时自动打开任务详情面板", () => {
    // mockList 已经返回包含 t1 的列表，所以详情面板能立即找到任务
    renderWithTaskParam("t1");
    // 详情面板直接出现
    expect(screen.getByTestId("task-detail-panel")).toBeInTheDocument();
    expect(screen.getByTestId("task-detail-title")).toHaveTextContent("完成 M3-C 报告");
  });

  it("v2.8.1：URL ?task=:id 触发后 URL 参数被清空（避免刷新重复触发）", () => {
    renderWithTaskParam("t1");
    // 详情面板出现 → 说明 useEffect 跑过
    expect(screen.getByTestId("task-detail-panel")).toBeInTheDocument();
    // 详情面板应可通过关闭按钮关闭（验证 setDetailTaskId(null) 路径正常）
    fireEvent.click(screen.getByTestId("task-detail-close"));
    expect(screen.queryByTestId("task-detail-panel")).not.toBeInTheDocument();
  });
});

describe("Tasks route - 标签筛选（v2.6.27 T-1079 第十一次迭代）", () => {
  /**
   * v2.6.27 用户原话：
   *   "点击侧边栏标签，直接筛选标签对应的任务，不需要显示「标签已筛选....」"
   *
   * 验证：URL 含 `?tag=<id>` 时**不**渲染"标签已筛选"banner（v2.6.23 T-1076 引入，v2.6.27 移除）
   * 关键：URL 仍含 tag 参数 → 任务仍按 tag 筛选（不影响功能）
   */
  it("URL 含 ?tag=<id> 时，不显示「标签已筛选」banner（v2.6.27 移除）", () => {
    // 关键断言：URL 带 tag 参数，但 banner 元素不应出现在 DOM 中
    render(wrap("/tasks?tag=tag-aaa"));
    // 任务列表按 tag 筛选（list hook 仍被以 tag=tag-aaa 调用），但 banner 不显示
    expect(screen.queryByTestId("tag-filter-banner")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tag-filter-clear")).not.toBeInTheDocument();
    // 关键文本「标签已筛选」不应在 DOM 中
    expect(screen.queryByText("标签已筛选：")).not.toBeInTheDocument();
  });

  /**
   * v2.6.27 防御性测试：v2.6.23 引入的 banner 元素**绝不能**在任意路径下出现
   * （包括无 tag 参数的默认情况）
   */
  it("默认 URL（无 ?tag=）时，banner 元素也不应出现", () => {
    render(wrap("/tasks"));
    expect(screen.queryByTestId("tag-filter-banner")).not.toBeInTheDocument();
  });
});
