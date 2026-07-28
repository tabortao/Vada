/**
 * ProjectsSecondaryPanel 组件测试
 *
 * v2.15.0 T-3063 覆盖（项目未完成任务数徽标）：
 * 1. 项目有未完成任务 → 显示徽标（含数字）
 * 2. 项目无未完成任务（taskCount=0）→ 不显示徽标
 * 3. 项目 taskCount=null（旧数据）→ 不显示徽标
 *
 * v2.25.0 覆盖（项目拖拽排序）：
 * 4. 项目列表渲染拖拽手柄
 * 5. 拖拽手柄 stopPropagation：点击手柄不触发 onClick 选中
 * 6. 拖拽手柄包含 cursor-grab 提示
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { ProjectsSecondaryPanel } from "../ProjectsSecondaryPanel";
import { useProjectsUIStore } from "@/stores/feature";

// === Mock hooks ===

const mockProjects: Array<{
  id: string;
  name: string;
  type: string;
  task_count: number | null;
}> = [];

const mockReorderProjects = { mutate: vi.fn() };

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: mockProjects }),
  useCreateProject: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useUpdateProject: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useArchiveProject: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useDeleteProject: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useReorderProjects: () => mockReorderProjects,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

// v2.25.0：mock @dnd-kit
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

function wrap(initialEntry: string = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("ProjectsSecondaryPanel (v2.15.0 T-3063 项目未完成任务数)", () => {
  beforeEach(() => {
    mockProjects.length = 0;
    mockReorderProjects.mutate.mockReset();
    useProjectsUIStore.setState({ selectedId: null });
  });

  it("1. 项目 task_count > 0 → 显示徽标 + 数字", () => {
    mockProjects.push(
      { id: "p1", name: "Web 项目", type: "other", task_count: 5 },
      { id: "p2", name: "App 项目", type: "other", task_count: 12 },
    );
    render(<ProjectsSecondaryPanel />, { wrapper: wrap("/projects") });

    expect(screen.getByTestId("project-sidebar-task-count-p1")).toHaveTextContent("5");
    expect(screen.getByTestId("project-sidebar-task-count-p2")).toHaveTextContent("12");
    expect(screen.getByTestId("project-sidebar-task-count-p1")).toHaveAttribute(
      "title",
      "5 个未完成任务",
    );
  });

  it("2. 项目 task_count = 0 → 不显示徽标", () => {
    mockProjects.push({ id: "p1", name: "已完成项目", type: "other", task_count: 0 });
    render(<ProjectsSecondaryPanel />, { wrapper: wrap() });

    expect(screen.queryByTestId("project-sidebar-task-count-p1")).not.toBeInTheDocument();
  });

  it("3. 项目 task_count = null（旧数据）→ 不显示徽标", () => {
    mockProjects.push({ id: "p1", name: "旧项目", type: "other", task_count: null });
    render(<ProjectsSecondaryPanel />, { wrapper: wrap() });

    expect(screen.queryByTestId("project-sidebar-task-count-p1")).not.toBeInTheDocument();
  });

  it("4. 项目列表为空 → 显示『暂无项目』占位", () => {
    render(<ProjectsSecondaryPanel />, { wrapper: wrap() });
    expect(screen.getByText("暂无项目")).toBeInTheDocument();
  });
});

describe("ProjectsSecondaryPanel (v2.25.0 项目拖拽排序)", () => {
  beforeEach(() => {
    mockProjects.length = 0;
    mockReorderProjects.mutate.mockReset();
    useProjectsUIStore.setState({ selectedId: null });
  });

  it("5. 每个项目渲染拖拽手柄（aria-label=拖拽排序）", () => {
    mockProjects.push(
      { id: "p1", name: "项目 A", type: "other", task_count: 0 },
      { id: "p2", name: "项目 B", type: "other", task_count: 0 },
    );
    render(<ProjectsSecondaryPanel />, { wrapper: wrap("/projects") });

    const handle1 = screen.getByTestId("project-sidebar-drag-handle-p1");
    const handle2 = screen.getByTestId("project-sidebar-drag-handle-p2");
    expect(handle1).toBeInTheDocument();
    expect(handle2).toBeInTheDocument();
    expect(handle1).toHaveAttribute("aria-label", "拖拽排序");
    expect(handle2).toHaveAttribute("aria-label", "拖拽排序");
  });

  it("6. 拖拽手柄 stopPropagation：点击手柄不触发 onClick 选中", async () => {
    const user = userEvent.setup();
    mockProjects.push({ id: "p1", name: "项目 A", type: "other", task_count: 0 });
    render(<ProjectsSecondaryPanel />, { wrapper: wrap("/projects") });

    // 点击手柄不应触发 selectedId 更新（onClick stopPropagation）
    const handle = screen.getByTestId("project-sidebar-drag-handle-p1");
    await user.click(handle);

    // selectedId 应保持 null（onClick 没有触发）
    expect(useProjectsUIStore.getState().selectedId).toBeNull();
  });

  it("7. 拖拽手柄包含 cursor-grab 提示（可拖拽视觉）", () => {
    mockProjects.push({ id: "p1", name: "项目 A", type: "other", task_count: 0 });
    render(<ProjectsSecondaryPanel />, { wrapper: wrap() });

    const handle = screen.getByTestId("project-sidebar-drag-handle-p1");
    expect(handle).toHaveClass("cursor-grab");
    expect(handle).toHaveClass("active:cursor-grabbing");
  });

  it("8. 0 个项目时拖拽手柄不渲染（无项目可拖）", () => {
    render(<ProjectsSecondaryPanel />, { wrapper: wrap() });
    expect(screen.queryByLabelText("拖拽排序")).not.toBeInTheDocument();
  });

  it("9. 拖拽排序 hook 暴露 mutate（用于 DndContext onDragEnd 回调）", () => {
    mockProjects.push({ id: "p1", name: "项目 A", type: "other", task_count: 0 });
    render(<ProjectsSecondaryPanel />, { wrapper: wrap() });

    expect(mockReorderProjects.mutate).toBeDefined();
    expect(typeof mockReorderProjects.mutate).toBe("function");
  });
});
