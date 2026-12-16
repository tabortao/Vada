/**
 * ProjectView（v2.38.1 UI 重构）单测
 *
 * 覆盖：
 * - 5 层结构仍渲染（年 → 周 → 项目 → 状态 → 任务）
 * - 周主卡片展示完成度进度（done/total 已完成）
 * - 周卡片「复制本周完成清单」写入剪贴板
 * - 系统状态使用 Lucide 图标（动森主题保留 emoji）
 * - 本周已完成任务清晰可读（标题不做删除线）
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { ProjectView } from "../ProjectView";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";

vi.mock("@/hooks/useReminder", () => ({
  useReminder: () => ({ data: null }),
  useSetReminder: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  useRemoveReminder: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: [] }),
}));
vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: [] }),
  useTagTree: () => ({ data: [] }),
}));
vi.mock("@/hooks/useTasks", () => ({
  useUpdateTask: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  useCompleteTask: () => ({ mutate: vi.fn() }),
  useDeleteTask: () => ({ mutate: vi.fn() }),
  useMoveTask: () => ({ mutate: vi.fn() }),
  useSetTaskStatus: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  useReorderTasks: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/hooks/useTaskStatuses", () => {
  const statuses = [
    { id: "s1", value: "doing", label: "进行中", icon: "⏳", color: "#F59E0B", kind: "active", sort_order: 0, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
    { id: "s2", value: "done", label: "已完成", icon: "✅", color: "#10B981", kind: "completed", sort_order: 3, is_system: true, created_at: "2026-01-01T00:00:00.000Z" },
  ];
  const map = new Map(statuses.map((s) => [s.value, s]));
  return {
    useTaskStatuses: () => ({ data: statuses }),
    useTaskStatusOptions: () => statuses.map((s) => ({ ...s })),
    useTaskStatusMap: () => map,
    useCreateTaskStatus: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useUpdateTaskStatus: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useDeleteTaskStatus: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
    useReorderTaskStatuses: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  };
});

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function W({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <BrowserRouter>{children}</BrowserRouter>
      </QueryClientProvider>
    );
  };
}

const projects: Project[] = [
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

function makeTask(over: Partial<Task>): Task {
  return {
    id: "t1",
    project_id: "p1",
    title: "任务",
    description: null,
    priority: 2,
    status: "doing",
    due_date: "2026-12-16T10:00:00.000Z",
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: null,
    is_favorite: false,
    inbox: false,
    created_at: "2026-12-15T00:00:00.000Z",
    updated_at: "2026-12-15T00:00:00.000Z",
    tag_ids: [],
    ...over,
  };
}

const tasks: Task[] = [
  makeTask({ id: "t1", title: "进行中的任务", status: "doing" }),
  makeTask({
    id: "t2",
    title: "已完成的任务",
    status: "done",
    completed_at: "2026-12-16T08:00:00.000Z",
  }),
];

function renderView() {
  return render(
    <ProjectView
      tasks={tasks}
      projects={projects}
      onComplete={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onMove={vi.fn()}
      onOpenDetail={vi.fn()}
    />,
    { wrapper: wrapper() },
  );
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("theme-animal-island");
  Object.assign(navigator, {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

describe("ProjectView - v2.38.1 重构", () => {
  it("渲染 5 层结构：年标题无框 + 周主卡片 + 项目/状态分组", () => {
    const { container } = renderView();
    expect(screen.getByTestId("project-view")).toBeInTheDocument();
    expect(screen.getByTestId("project-year-2026")).toBeInTheDocument();
    expect(container.querySelector("[data-testid^='project-week-']")).not.toBeNull();
    expect(screen.getAllByText("Vada").length).toBeGreaterThan(0);
    expect(screen.getByTestId("project-status-doing")).toBeInTheDocument();
    expect(screen.getByTestId("project-status-done")).toBeInTheDocument();
  });

  it("周主卡片展示完成度进度（1/2 已完成）", () => {
    renderView();
    expect(screen.getAllByText("1/2 已完成").length).toBeGreaterThan(0);
  });

  it("系统状态使用 Lucide 图标，动森主题保留 emoji", () => {
    const { unmount } = renderView();
    expect(
      screen.getByTestId("project-status-icon-doing").querySelector("svg"),
    ).not.toBeNull();
    unmount();
    document.documentElement.classList.add("theme-animal-island");
    renderView();
    expect(screen.getByTestId("project-status-icon-doing")).toHaveTextContent("⏳");
    document.documentElement.classList.remove("theme-animal-island");
  });

  it("本周已完成任务清晰可读：标题不做删除线、不整体压暗", () => {
    renderView();
    // 找到已完成任务标题对应的元素
    const titles = screen.getAllByTestId("task-item-title");
    const doneEl = titles.find((el) => el.textContent === "已完成的任务")!;
    expect(doneEl).toBeTruthy();
    expect(doneEl.className).not.toContain("line-through");
    expect(doneEl.className).toContain("text-foreground/80");
  });

  it("复制本周完成清单 → 写入剪贴板（标注完成状态）", async () => {
    renderView();
    const copyBtn = screen.getAllByLabelText("复制本周完成清单")[0];
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalled();
    });
    const text = (navigator.clipboard.writeText as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(text).toContain("已完成的任务");
    expect(text).toContain("- [x] 已完成的任务");
  });
});
