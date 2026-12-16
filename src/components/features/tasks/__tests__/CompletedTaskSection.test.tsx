/**
 * CompletedTaskSection 组件测试
 *
 * 覆盖：
 * - 默认展开（渲染列表）
 * - 点击 toggle 折叠 / 展开
 * - aria-expanded 同步状态
 * - 空 tasks 数组时仍渲染标题（计数 0）
 * - 回调传递正确
 * - 折叠偏好写入 localStorage
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";

import { CompletedTaskSection } from "../CompletedTaskSection";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";

/**
 * 为所有 render 提供 QueryClientProvider + BrowserRouter
 * v2.6.23 T-1077.6：TaskItem 渲染 TagBadgeList 用 useTags + useNavigate，
 * 必须包 BrowserRouter 才能用 useNavigate。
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

// v2.6.23 T-1077.6：mock 标签 hooks
vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: [] }),
  useTagTree: () => ({ data: [] }),
  useCreateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useUpdateTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useDeleteTag: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useReorderTags: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
  useSetTagPinned: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
}));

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
    color: null,
  },
];

const sampleTasks: Task[] = [
  {
    id: "t1",
    project_id: "p1",
    title: "完成 M3-C",
    description: null,
    priority: 1,
    status: "done",
    due_date: null,
    started_at: null,
    completed_at: "2026-07-08T00:00:00.000Z",
    estimated_minutes: null,
    actual_minutes: 60,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-08T00:00:00.000Z",
    tag_ids: [],
  },
  {
    id: "t2",
    project_id: null,
    title: "复盘昨日",
    description: null,
    priority: 3,
    status: "done",
    due_date: null,
    started_at: null,
    completed_at: "2026-07-07T00:00:00.000Z",
    estimated_minutes: null,
    actual_minutes: null,
    is_favorite: false,
    inbox: true,
    created_at: "2026-07-07T00:00:00.000Z",
    updated_at: "2026-07-07T00:00:00.000Z",
    tag_ids: [],
  },
];

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
});

describe("CompletedTaskSection", () => {
  it("v2.38.1 默认收起：渲染标题 + 计数，不渲染任务列表", () => {
    render(
      <CompletedTaskSection
        tasks={sampleTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    expect(screen.getByTestId("completed-task-section")).toBeInTheDocument();
    expect(screen.getByTestId("completed-toggle")).toHaveTextContent("已完成");
    expect(screen.getByTestId("completed-toggle")).toHaveTextContent("(2)");
    expect(screen.queryByTestId("completed-task-list")).not.toBeInTheDocument();
  });

  it("默认 aria-expanded 为 false（收起）", () => {
    render(
      <CompletedTaskSection
        tasks={sampleTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    expect(screen.getByTestId("completed-toggle")).toHaveAttribute("aria-expanded", "false");
  });

  it("点击 toggle 展开：列表渲染 + aria-expanded=true", async () => {
    const user = userEvent.setup();
    render(
      <CompletedTaskSection
        tasks={sampleTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    await user.click(screen.getByTestId("completed-toggle"));
    expect(screen.getByTestId("completed-task-list")).toBeInTheDocument();
    expect(screen.getByText("完成 M3-C")).toBeInTheDocument();
    expect(screen.getByText("复盘昨日")).toBeInTheDocument();
    expect(screen.getByTestId("completed-toggle")).toHaveAttribute("aria-expanded", "true");
  });

  it("再次点击 toggle 收起", async () => {
    const user = userEvent.setup();
    render(
      <CompletedTaskSection
        tasks={sampleTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    const toggle = screen.getByTestId("completed-toggle");
    await user.click(toggle);
    await user.click(toggle);
    expect(screen.queryByTestId("completed-task-list")).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("空任务数组：仅渲染标题，计数 0，不渲染列表", () => {
    render(
      <CompletedTaskSection
        tasks={[]}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    expect(screen.getByTestId("completed-toggle")).toHaveTextContent("(0)");
    expect(screen.queryByTestId("completed-task-list")).not.toBeInTheDocument();
  });

  it("点击任务行触发 onOpenDetail", async () => {
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    render(
      <CompletedTaskSection
        tasks={sampleTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={onOpenDetail}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    await user.click(screen.getByTestId("completed-toggle"));
    await user.click(screen.getByText("完成 M3-C"));
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
  });

  it("折叠状态写入 localStorage", async () => {
    const user = userEvent.setup();
    render(
      <CompletedTaskSection
        tasks={sampleTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    // v2.38.1：默认收起 → 1
    expect(window.localStorage.getItem("tasks.completedCollapsed")).toBe("1");
    await user.click(screen.getByTestId("completed-toggle"));
    expect(window.localStorage.getItem("tasks.completedCollapsed")).toBe("0");
  });

  it("初始化时从 localStorage 读取折叠状态", () => {
    window.localStorage.setItem("tasks.completedCollapsed", "0");
    render(
      <CompletedTaskSection
        tasks={sampleTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    expect(screen.getByTestId("completed-task-list")).toBeInTheDocument();
    expect(screen.getByTestId("completed-toggle")).toHaveAttribute("aria-expanded", "true");
  });
});

describe("CompletedTaskSection - cancelled variant（v1.8.0）", () => {
  const cancelledTasks: Task[] = [
    {
      ...sampleTasks[0],
      id: "c1",
      status: "cancelled",
      title: "废弃的功能",
      completed_at: null,
    },
  ];

  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("cancelled variant 默认折叠：列表不渲染 + aria-expanded=false", () => {
    render(
      <CompletedTaskSection
        variant="cancelled"
        tasks={cancelledTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    expect(screen.getByTestId("cancelled-task-section")).toBeInTheDocument();
    expect(screen.getByTestId("cancelled-toggle")).toHaveTextContent("已取消");
    expect(screen.getByTestId("cancelled-toggle")).toHaveTextContent("(1)");
    expect(screen.queryByTestId("cancelled-task-list")).not.toBeInTheDocument();
    expect(screen.getByTestId("cancelled-toggle")).toHaveAttribute("aria-expanded", "false");
  });

  it("cancelled variant 点击展开后渲染任务", async () => {
    const user = userEvent.setup();
    render(
      <CompletedTaskSection
        variant="cancelled"
        tasks={cancelledTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    await user.click(screen.getByTestId("cancelled-toggle"));
    expect(screen.getByTestId("cancelled-task-list")).toBeInTheDocument();
    expect(screen.getByText("废弃的功能")).toBeInTheDocument();
  });

  it("cancelled variant 折叠状态写入 tasks.cancelledCollapsed", async () => {
    const user = userEvent.setup();
    render(
      <CompletedTaskSection
        variant="cancelled"
        tasks={cancelledTasks}
        onComplete={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onMove={vi.fn()}
        onOpenDetail={vi.fn()}
        projects={sampleProjects}
      />, { wrapper: createWrapper() }
    );
    // 默认折叠 → 1
    expect(window.localStorage.getItem("tasks.cancelledCollapsed")).toBe("1");
    // 点击展开 → 0
    await user.click(screen.getByTestId("cancelled-toggle"));
    expect(window.localStorage.getItem("tasks.cancelledCollapsed")).toBe("0");
  });

  it("cancelled variant 与 done variant 共存不冲突", () => {
    // 同时渲染两个折叠区，localStorage 各自独立
    render(
      <div>
        <CompletedTaskSection
          variant="done"
          tasks={sampleTasks}
          onComplete={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onMove={vi.fn()}
          onOpenDetail={vi.fn()}
          projects={sampleProjects}
        />
        <CompletedTaskSection
          variant="cancelled"
          tasks={cancelledTasks}
          onComplete={vi.fn()}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onMove={vi.fn()}
          onOpenDetail={vi.fn()}
          projects={sampleProjects}
        />
      </div>, { wrapper: createWrapper() }
    );
    // 两个折叠区都存在
    expect(screen.getByTestId("completed-task-section")).toBeInTheDocument();
    expect(screen.getByTestId("cancelled-task-section")).toBeInTheDocument();
    // 各自 localStorage 独立
    expect(window.localStorage.getItem("tasks.completedCollapsed")).toBe("1");
    expect(window.localStorage.getItem("tasks.cancelledCollapsed")).toBe("1");
  });
});
