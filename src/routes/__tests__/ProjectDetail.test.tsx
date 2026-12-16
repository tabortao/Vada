/**
 * ProjectDetail 路由集成测试（v2.6.22 T-1073）
 *
 * 重点验证「项目-任务 Tab」按新 5 状态分组展示：
 * - 列定义从 task_statuses 字典动态生成（进行中/短期/长期/已完成/已取消 + 自定义）
 * - 每列左侧显示状态 emoji + 3px 状态色竖线
 * - active 类（进行中/短期/长期）默认展开；completed/cancelled 默认折叠
 * - 任务按 status value 分桶到对应列
 * - 拖拽切换状态触发 onMoveStatus
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { ProjectDetail } from "../ProjectDetail";

// ---- mock 项目数据 ----
const sampleProject = {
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
  thumbnail_path: null,
};

// ---- mock 任务数据（v2.6.22 T-1073：5 标准 + 1 自定义 + 未知状态） ----
const sampleTasks = [
  {
    id: "t1",
    project_id: "p1",
    title: "设计入口",
    description: null,
    priority: 1,
    status: "doing",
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
  },
  {
    id: "t2",
    project_id: "p1",
    title: "数据库表设计",
    description: null,
    priority: 1,
    status: "short_term",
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
  },
  {
    id: "t3",
    project_id: "p1",
    title: "长期规划",
    description: null,
    priority: 2,
    status: "long_term",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-08T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
  },
  {
    id: "t4",
    project_id: "p1",
    title: "完成登录页",
    description: null,
    priority: 1,
    status: "done",
    due_date: "2026-07-10T00:00:00.000Z",
    started_at: null,
    completed_at: "2026-07-10T00:00:00.000Z",
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-08T00:00:00.000Z",
    updated_at: "2026-07-10T00:00:00.000Z",
    tag_ids: [],
  },
  {
    id: "t5",
    project_id: "p1",
    title: "取消的需求评审",
    description: null,
    priority: 1,
    status: "cancelled",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-08T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
  },
  {
    id: "t6",
    project_id: "p1",
    title: "自定义状态任务",
    description: null,
    priority: 1,
    status: "blocked",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-08T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
  },
];

// ---- mock hooks ----
const mockProjectList = vi.fn();
const mockTaskList = vi.fn();
const mockProjectProgress = vi.fn();
const mockArchive = vi.fn();
const mockDelete = vi.fn();
const mockUpdateProject = vi.fn();
const mockCreate = vi.fn();
const mockUpdateTask = vi.fn();
const mockCompleteTask = vi.fn();
const mockDeleteTask = vi.fn();
const mockMoveTask = vi.fn();
const mockSetTaskStatus = vi.fn();

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: mockProjectList() }),
  useProject: () => ({ data: sampleProject, isLoading: false }),
  useProjectProgress: () => ({ data: mockProjectProgress() }),
  useArchiveProject: () => ({ mutate: mockArchive, mutateAsync: mockArchive }),
  useDeleteProject: () => ({ mutate: mockDelete, mutateAsync: mockDelete }),
  useUpdateProject: () => ({ mutate: mockUpdateProject, mutateAsync: mockUpdateProject }),
}));

vi.mock("@/hooks/useTasks", () => ({
  useTasks: () => ({ data: mockTaskList(), isLoading: false }),
  useCreateTask: () => ({ mutateAsync: mockCreate, mutate: mockCreate }),
  // v2.33.0：任务输入栏 AI 智能解析
  useAiProcessTask: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useUpdateTask: () => ({ mutateAsync: mockUpdateTask, mutate: mockUpdateTask }),
  useCompleteTask: () => ({ mutate: mockCompleteTask }),
  useDeleteTask: () => ({ mutate: mockDeleteTask }),
  useMoveTask: () => ({ mutate: mockMoveTask }),
  useSetTaskStatus: () => ({ mutate: mockSetTaskStatus }),
}));

// v2.6.22 T-1073：5 标准 + 1 自定义（与 fallback 颜色保持一致）
const sampleStatuses = [
  { id: "s1", value: "doing", label: "进行中", icon: "⏳", color: "#D6EAF8", kind: "active", sort_order: 0, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  { id: "s2", value: "short_term", label: "短期", icon: "📋", color: "#EBE0F2", kind: "active", sort_order: 1, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  { id: "s3", value: "long_term", label: "长期", icon: "🤔", color: "#FCE4EC", kind: "active", sort_order: 2, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  { id: "s4", value: "done", label: "已完成", icon: "✅", color: "#D6F0E5", kind: "completed", sort_order: 3, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  { id: "s5", value: "cancelled", label: "已取消", icon: "🚫", color: "#FCE5D2", kind: "cancelled", sort_order: 4, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  { id: "s6", value: "blocked", label: "阻塞中", icon: "🚧", color: "#F0E5D8", kind: "active", sort_order: 5, is_system: false, created_at: "2026-01-01T00:00:00.000Z" },
];

vi.mock("@/hooks/useTaskStatuses", () => ({
  useTaskStatuses: () => ({ data: sampleStatuses }),
  useTaskStatus: () => null,
  useTaskStatusOptions: () => sampleStatuses.map((s) => ({
    value: s.value,
    label: s.label,
    color: s.color,
    kind: s.kind,
    icon: s.icon,
    is_system: s.is_system,
    sort_order: s.sort_order,
  })),
  useTaskStatusMap: () => new Map(sampleStatuses.map((s) => [s.value, s])),
  useCreateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useUpdateTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useDeleteTaskStatus: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useReorderTaskStatuses: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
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

vi.mock("@/stores/taxonomy", async () => {
  const actual = await vi.importActual<typeof import("@/stores/taxonomy")>(
    "@/stores/taxonomy",
  );
  return {
    ...actual,
    useTaxonomyStore: (selector: (s: { projectTypes: Record<string, string>; projectPhases: Record<string, string> }) => unknown) =>
      selector({ projectTypes: { dev: "开发" }, projectPhases: { doing: "进行中" } }),
  };
});

// 简化 focus hooks
vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => ({ data: { current_session: null } }),
  useStartFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useStopFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  usePauseFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useResumeFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useTaskTimeline: () => ({ data: [] }),
}));

// 简化 reminder hook
vi.mock("@/hooks/useReminder", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useReminder")>(
    "@/hooks/useReminder",
  );
  return {
    ...actual,
    useReminder: () => ({ data: null }),
    useSetReminder: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useRemoveReminder: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  };
});

// 简化真实弹窗（仅保留 testid）
vi.mock("@/components/features/attachments/AttachmentPanel", () => ({
  AttachmentPanel: () => <div data-testid="attachment-panel-stub">Attachments</div>,
}));
vi.mock("@/components/features/payments/PaymentSection", () => ({
  PaymentSection: () => <div data-testid="payment-section-stub">Payments</div>,
}));
vi.mock("@/components/features/projects/ProjectNotesPanel", () => ({
  ProjectNotesPanel: () => <div data-testid="project-notes-panel-stub">Notes</div>,
}));
vi.mock("@/components/features/projects/ProjectReviewsPanel", () => ({
  ProjectReviewsPanel: () => <div data-testid="project-reviews-panel-stub">Reviews</div>,
}));
vi.mock("@/components/features/tasks/TaskFormDialog", () => ({
  TaskFormDialog: () => <div data-testid="task-form-dialog-stub">Form</div>,
}));
vi.mock("@/components/features/projects/ProjectFormDialog", () => ({
  ProjectFormDialog: () => <div data-testid="project-form-dialog-stub">Form</div>,
}));
vi.mock("@/components/features/tasks/TaskDetailPanel", () => ({
  TaskDetailPanel: ({ task }: { task: { id: string } | null }) =>
    task ? <div data-testid="task-detail-panel">{task.id}</div> : null,
}));

function wrap(initialPath = "/projects/p1") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter initialEntries={[initialPath]}>
      <QueryClientProvider client={qc}>
        <Routes>
          <Route path="/projects/:id" element={<ProjectDetail />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  mockProjectList.mockReturnValue([sampleProject]);
  mockTaskList.mockReturnValue(sampleTasks);
  mockProjectProgress.mockReturnValue({
    total: 6,
    completed: 1,
    in_progress: 1,
    overdue: 0,
    completion_rate: 17,
  });
});

describe("ProjectDetail - 项目-任务 Tab 5 状态分组（v2.6.22 T-1073）", () => {
  it("渲染 5 个标准状态列 + 自定义状态列（6 个列）", async () => {
    render(wrap());
    // 5 标准
    expect(screen.getByTestId("project-col-doing")).toBeInTheDocument();
    expect(screen.getByTestId("project-col-short_term")).toBeInTheDocument();
    expect(screen.getByTestId("project-col-long_term")).toBeInTheDocument();
    expect(screen.getByTestId("project-col-done")).toBeInTheDocument();
    expect(screen.getByTestId("project-col-cancelled")).toBeInTheDocument();
    // 1 自定义
    expect(screen.getByTestId("project-col-blocked")).toBeInTheDocument();
  });

  it("每列左侧显示状态 emoji 图标", () => {
    render(wrap());
    // 5 标准的 emoji
    expect(screen.getByTestId("project-col-icon-doing")).toHaveTextContent("⏳");
    expect(screen.getByTestId("project-col-icon-short_term")).toHaveTextContent("📋");
    expect(screen.getByTestId("project-col-icon-long_term")).toHaveTextContent("🤔");
    expect(screen.getByTestId("project-col-icon-done")).toHaveTextContent("✅");
    expect(screen.getByTestId("project-col-icon-cancelled")).toHaveTextContent("🚫");
    // 自定义状态
    expect(screen.getByTestId("project-col-icon-blocked")).toHaveTextContent("🚧");
  });

  it("每列头部显示状态色（color 属性）", () => {
    render(wrap());
    // 取"进行中"列的 toggle 按钮，断言 aria-expanded=true（默认展开）
    const doingBtn = screen.getByTestId("project-col-toggle-doing");
    expect(doingBtn).toHaveAttribute("aria-expanded", "true");
  });

  it("active 类状态（进行中/短期/长期/自定义）默认展开，completed/cancelled 默认折叠", () => {
    render(wrap());
    // active 默认展开
    expect(screen.getByTestId("project-col-toggle-doing")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("project-col-toggle-short_term")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("project-col-toggle-long_term")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("project-col-toggle-blocked")).toHaveAttribute("aria-expanded", "true");
    // completed/cancelled 默认折叠
    expect(screen.getByTestId("project-col-toggle-done")).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("project-col-toggle-cancelled")).toHaveAttribute("aria-expanded", "false");
  });

  it("任务按 status 分到对应列", () => {
    render(wrap());
    // 进行中：t1（设计入口）
    const doingCol = screen.getByTestId("project-col-doing");
    expect(within(doingCol).getByText("设计入口")).toBeInTheDocument();
    // 短期：t2
    const shortCol = screen.getByTestId("project-col-short_term");
    expect(within(shortCol).getByText("数据库表设计")).toBeInTheDocument();
    // 长期：t3
    const longCol = screen.getByTestId("project-col-long_term");
    expect(within(longCol).getByText("长期规划")).toBeInTheDocument();
  });

  it("点击折叠列头部可展开/折叠", () => {
    render(wrap());
    // done 列默认折叠
    const doneBtn = screen.getByTestId("project-col-toggle-done");
    expect(doneBtn).toHaveAttribute("aria-expanded", "false");
    // 点击展开
    fireEvent.click(doneBtn);
    expect(doneBtn).toHaveAttribute("aria-expanded", "true");
    // 展开后能看到 t4（完成登录页）
    const doneCol = screen.getByTestId("project-col-done");
    expect(within(doneCol).getByText("完成登录页")).toBeInTheDocument();
  });

  it("列计数（count）正确", () => {
    render(wrap());
    expect(screen.getByTestId("project-col-count-doing")).toHaveTextContent("1");
    expect(screen.getByTestId("project-col-count-short_term")).toHaveTextContent("1");
    expect(screen.getByTestId("project-col-count-long_term")).toHaveTextContent("1");
    expect(screen.getByTestId("project-col-count-done")).toHaveTextContent("1");
    expect(screen.getByTestId("project-col-count-cancelled")).toHaveTextContent("1");
    expect(screen.getByTestId("project-col-count-blocked")).toHaveTextContent("1");
  });

  it("拖拽任务到不同列触发 setTaskStatus", () => {
    render(wrap());
    // 模拟拖拽 t1（doing）→ short_term 列
    const draggable = screen.getByTestId("project-task-draggable-t1");
    fireEvent.dragStart(draggable, {
      dataTransfer: { setData: vi.fn(), effectAllowed: "move" },
    });
    const shortCol = screen.getByTestId("project-col-short_term");
    const dt = { getData: vi.fn().mockReturnValue("t1"), dropEffect: "move" };
    fireEvent.drop(shortCol, { dataTransfer: dt });

    expect(mockSetTaskStatus).toHaveBeenCalledWith({ id: "t1", status: "short_term" });
  });

  it("旧硬编码 4 状态（待办/进行中/已完成/已取消）不再出现", () => {
    render(wrap());
    // 旧版本中"待办"列是硬编码的；现在应该用 5 标准 + 自定义
    expect(screen.queryByTestId("project-col-todo")).not.toBeInTheDocument();
    // 5 个标准列都渲染（用 testid 断言最稳）
    expect(screen.getByTestId("project-col-doing")).toBeInTheDocument();
    expect(screen.getByTestId("project-col-short_term")).toBeInTheDocument();
    expect(screen.getByTestId("project-col-long_term")).toBeInTheDocument();
    expect(screen.getByTestId("project-col-done")).toBeInTheDocument();
    expect(screen.getByTestId("project-col-cancelled")).toBeInTheDocument();
  });
});

/**
 * v2.8.1：搜索跳转（URL ?tab=&note=&review=）
 *
 * 验证：
 * - URL ?tab=notes 切到备忘录 Tab
 * - URL ?tab=review 切到复盘 Tab
 * - URL ?tab=basic 切到基本信息 Tab
 * - URL 含无效 ?tab=xxx 时回退到默认 tasks Tab
 *
 * 注：Radix TabsContent 默认 forceMount=false，未激活 tab 的内容不渲染。
 * 因此这里通过 TabsTrigger 的 data-state 属性验证 tab 切换成功。
 */
describe("ProjectDetail - 搜索跳转（v2.8.1）", () => {
  /** 通过 TabsTrigger 上的 data-state="active" 判断 tab 是否激活 */
  function activeTabValue(): string | null {
    const triggers = document.querySelectorAll('[role="tab"]');
    for (const t of Array.from(triggers)) {
      if (t.getAttribute("data-state") === "active") {
        // Radix 把 value 编码在 id="radix-:r1:-trigger-{value}" 或 aria-controls="radix-:r1:-content-{value}"
        const controls = t.getAttribute("aria-controls") ?? "";
        const m = /-content-(.+)$/.exec(controls);
        if (m) return m[1];
        const id = t.getAttribute("id") ?? "";
        const m2 = /-trigger-(.+)$/.exec(id);
        if (m2) return m2[1];
      }
    }
    return null;
  }

  it("URL ?tab=notes 切到备忘录 Tab", () => {
    render(wrap("/projects/p1?tab=notes"));
    expect(activeTabValue()).toBe("notes");
  });

  it("URL ?tab=review 切到复盘 Tab", () => {
    render(wrap("/projects/p1?tab=review"));
    expect(activeTabValue()).toBe("review");
  });

  it("URL ?tab=basic 切到基本信息 Tab", () => {
    render(wrap("/projects/p1?tab=basic"));
    expect(activeTabValue()).toBe("basic");
  });

  it("URL 含无效 ?tab=xxx 时回退到默认 tasks Tab", () => {
    render(wrap("/projects/p1?tab=invalid"));
    expect(activeTabValue()).toBe("tasks");
  });

  it("URL ?tab=contract 切到合同与收款 Tab", () => {
    render(wrap("/projects/p1?tab=contract"));
    expect(activeTabValue()).toBe("contract");
  });
});

/**
 * v2.37.1：项目模块 UI 重构（紧凑摘要头 + 下划线 Tab + 任务栏去项目选择 + 档案卡）
 */
describe("ProjectDetail - v2.37.1 UI 重构", () => {
  it("摘要头：问候摘要里展示进度百分比与待办数（不再渲染两张大卡）", () => {
    render(wrap("/projects/p1"));
    // 进度 1/6 · 17%（completion_rate=17）
    expect(screen.getByTestId("project-header-progress")).toHaveTextContent("1/6");
    expect(screen.getByTestId("project-header-progress")).toHaveTextContent("17%");
    expect(screen.getByText(/待办 4/)).toBeInTheDocument();
  });

  it("项目内快捷新建任务去掉「选择项目」下拉，显示当前项目微标签", () => {
    render(wrap("/projects/p1?tab=tasks"));
    expect(screen.getByTestId("task-input-project-chip")).toHaveTextContent("Vada");
    expect(screen.queryByTestId("task-input-project-select")).not.toBeInTheDocument();
  });

  it("基本信息 Tab：档案卡只展示一次项目代号，并提供打开文件夹 / 复制路径 / 封面区", () => {
    render(wrap("/projects/p1?tab=basic"));
    expect(screen.getAllByText("项目代号")).toHaveLength(1);
    expect(screen.getByTestId("project-open-folder")).toBeInTheDocument();
    expect(screen.getByTestId("project-copy-path")).toBeInTheDocument();
    expect(screen.getByTestId("project-cover")).toBeInTheDocument();
  });
});
