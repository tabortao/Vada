/**
 * ProjectsSecondaryPanel 组件测试
 *
 * v2.15.0 T-3063 覆盖（项目未完成任务数徽标）：
 * 1. 项目有未完成任务 → 显示徽标（含数字）
 * 2. 项目无未完成任务（taskCount=0）→ 不显示徽标
 * 3. 项目 taskCount=null（旧数据）→ 不显示徽标
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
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

vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: mockProjects }),
  useCreateProject: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useUpdateProject: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useArchiveProject: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
  useDeleteProject: () => ({ mutateAsync: vi.fn(), mutate: vi.fn() }),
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
