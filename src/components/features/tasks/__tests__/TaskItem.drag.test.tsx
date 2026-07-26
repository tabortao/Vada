/**
 * TaskItem 拖拽手柄测试（v2.20.0）
 *
 * 验证 [TaskItem.tsx](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskItem.tsx) 的拖拽功能：
 *
 * 1. `draggable=false`（默认）→ 不渲染拖拽手柄
 * 2. `draggable=true` → 渲染拖拽手柄（GripVertical 图标）
 * 3. 手柄 aria-label = "拖拽排序"
 * 4. 手柄点击不触发 onOpenDetail（stopPropagation）
 * 5. 拖拽时 isDragging 状态生效（opacity-50）
 * 6. useSortable 接收正确的 disabled 参数
 *
 * Mock 策略：
 * - `@dnd-kit/sortable`：返回可控的 mock useSortable
 * - `ReminderDialog` / `TaskContextMenu` / `TagBadgeList`：直接 mock 为空组件，避免内部 hook 链
 * - 业务 hooks（useUpdateTask / useSetTaskStatus / useTags / useReminder / useTaskActions）：空实现
 *
 * 用户原话："拖拽不需要切换模式，直接拖拽任务左侧就可以拖拽排序"
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

// === Mock @dnd-kit/sortable ===
// useSortable 必须在顶层调用（TaskItem 内部），所以提供可控的 mock
type SortableArgs = { id: string; disabled?: boolean };
type SortableReturn = {
  attributes: Record<string, unknown>;
  listeners: Record<string, unknown>;
  setNodeRef: (el: HTMLElement | null) => void;
  transform: unknown;
  transition: unknown;
  isDragging: boolean;
};

const mockUseSortable = vi.fn<(args: SortableArgs) => SortableReturn>(() => ({
  attributes: { "aria-roledescription": "sortable" },
  listeners: { onPointerDown: vi.fn() },
  setNodeRef: vi.fn(),
  transform: null,
  transition: null,
  isDragging: false,
}));

vi.mock("@dnd-kit/sortable", () => ({
  useSortable: (args: SortableArgs) => mockUseSortable(args),
  verticalListSortingStrategy: "verticalListSortingStrategy",
}));

vi.mock("@dnd-kit/utilities", () => ({
  CSS: {
    Transform: {
      toString: (t: unknown) => (t ? "translate(0px, 0px)" : null),
    },
  },
}));

vi.mock("@dnd-kit/core", () => ({
  DndContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  PointerSensor: "PointerSensor",
  useSensor: () => ({}),
  useSensors: (...sensors: unknown[]) => sensors,
  closestCenter: "closestCenter",
}));

// === Mock 子组件（避免内部 hook 链） ===
vi.mock("@/components/features/tasks/ReminderDialog", () => ({
  ReminderDialog: () => null,
}));

vi.mock("@/components/features/tasks/TaskContextMenu", () => ({
  TaskContextMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/features/tasks/TagBadgeList", () => ({
  TagBadgeList: () => null,
}));

// === Mock 业务 hooks（空实现，避免 IPC 调用） ===
vi.mock("@/hooks/useTasks", () => ({
  useUpdateTask: () => ({ mutate: vi.fn() }),
  useSetTaskStatus: () => ({ mutate: vi.fn() }),
}));

vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: [] }),
}));

vi.mock("@/hooks/useTaskStatuses", () => ({
  useTaskStatusMap: () => new Map(),
  useTaskStatusOptions: () => [],
}));

vi.mock("@/hooks/useReminder", () => ({
  useReminder: () => ({ data: undefined }),
  useSetReminder: () => ({ mutate: vi.fn() }),
  useRemoveReminder: () => ({ mutate: vi.fn() }),
}));

vi.mock("@/hooks/useTaskActions", () => ({
  useTaskActions: () => ({ startFocus: vi.fn() }),
}));

vi.mock("@/lib/statusDisplay", () => ({
  resolveStatusDisplay: () => ({
    kind: "active",
    label: "待办",
    color: "#64748B",
    emoji: "",
    Icon: () => null,
  }),
}));

vi.mock("@/lib/projectColors", () => ({
  resolveProjectColor: () => "#5B5BD6",
  INBOX_COLOR: "#5B5BD6",
}));

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

const baseTask = {
  id: "task-1",
  project_id: null,
  title: "测试任务",
  description: null,
  priority: 2,
  status: "short_term",
  due_date: null,
  started_at: null,
  completed_at: null,
  estimated_minutes: null,
  actual_minutes: 0,
  is_favorite: false,
  inbox: true,
  created_at: "2026-07-01T00:00:00Z",
  updated_at: "2026-07-01T00:00:00Z",
  tag_ids: [],
  sort_order: 0,
};

function makeProps(overrides: Record<string, unknown> = {}) {
  return {
    task: baseTask,
    projectName: "收件箱",
    onComplete: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onMove: vi.fn(),
    projects: [],
    ...overrides,
  };
}

describe("TaskItem 拖拽手柄 (v2.20.0)", () => {
  beforeEach(() => {
    mockUseSortable.mockClear();
    // 默认返回非拖拽态
    mockUseSortable.mockReturnValue({
      attributes: { "aria-roledescription": "sortable" },
      listeners: { onPointerDown: vi.fn() },
      setNodeRef: vi.fn(),
      transform: null,
      transition: null,
      isDragging: false,
    });
  });

  it("1. draggable=false（默认）→ 不渲染拖拽手柄", async () => {
    const { TaskItem } = await import("../TaskItem");
    render(<TaskItem {...makeProps({ draggable: false })} />, { wrapper: wrap() });
    expect(screen.queryByTestId(`task-drag-handle-${baseTask.id}`)).not.toBeInTheDocument();
  });

  it("2. draggable=true → 渲染拖拽手柄", async () => {
    const { TaskItem } = await import("../TaskItem");
    render(<TaskItem {...makeProps({ draggable: true })} />, { wrapper: wrap() });
    expect(screen.getByTestId(`task-drag-handle-${baseTask.id}`)).toBeInTheDocument();
  });

  it("3. 手柄 aria-label = '拖拽排序'", async () => {
    const { TaskItem } = await import("../TaskItem");
    render(<TaskItem {...makeProps({ draggable: true })} />, { wrapper: wrap() });
    expect(screen.getByLabelText("拖拽排序")).toBeInTheDocument();
  });

  it("4. 手柄点击不触发 onOpenDetail（stopPropagation）", async () => {
    const { TaskItem } = await import("../TaskItem");
    const onOpenDetail = vi.fn();
    render(<TaskItem {...makeProps({ draggable: true, onOpenDetail })} />, {
      wrapper: wrap(),
    });
    const handle = screen.getByTestId(`task-drag-handle-${baseTask.id}`);
    fireEvent.click(handle);
    expect(onOpenDetail).not.toHaveBeenCalled();
  });

  it("5. 拖拽时 isDragging=true → 任务行 opacity-50", async () => {
    // 让 useSortable 返回 isDragging=true
    mockUseSortable.mockReturnValue({
      attributes: { "aria-roledescription": "sortable" },
      listeners: { onPointerDown: vi.fn() },
      setNodeRef: vi.fn(),
      transform: null,
      transition: null,
      isDragging: true,
    });
    const { TaskItem } = await import("../TaskItem");
    render(<TaskItem {...makeProps({ draggable: true })} />, { wrapper: wrap() });
    const item = screen.getByTestId("task-item");
    expect(item.className).toContain("opacity-50");
  });

  it("6. draggable=true 时 useSortable 收到 disabled=false", async () => {
    const { TaskItem } = await import("../TaskItem");
    render(<TaskItem {...makeProps({ draggable: true })} />, { wrapper: wrap() });
    expect(mockUseSortable).toHaveBeenCalled();
    const callArgs = mockUseSortable.mock.calls[0][0];
    expect(callArgs.id).toBe(baseTask.id);
    expect(callArgs.disabled).toBe(false);
  });

  it("7. draggable=false 时 useSortable 收到 disabled=true", async () => {
    const { TaskItem } = await import("../TaskItem");
    render(<TaskItem {...makeProps({ draggable: false })} />, { wrapper: wrap() });
    expect(mockUseSortable).toHaveBeenCalled();
    const callArgs = mockUseSortable.mock.calls[0][0];
    expect(callArgs.id).toBe(baseTask.id);
    expect(callArgs.disabled).toBe(true);
  });
});
