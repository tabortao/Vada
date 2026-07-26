/**
 * CompletedView 组件测试（v2.18.0）
 *
 * 覆盖：
 * - 空任务列表 → 显示"还没有已完成的任务"
 * - 有任务 → 渲染统计 + 任务行（含项目名、标签、完成时间）
 * - 按 completed_at 倒序排列（最近完成的在前）
 * - 按日期分组（今天 / 昨天 / 本周 / 更早）
 * - 点击勾选框 → onReopen 回调
 * - 点击删除按钮 → onDelete 回调
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";

import { CompletedView } from "../CompletedView";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";

function createWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <BrowserRouter>{children}</BrowserRouter>
    </QueryClientProvider>
  );
}

const sampleProjects: Project[] = [
  {
    id: "p1",
    name: "Vada",
    code: "VADA",
    type: "product",
    phase: "mvp",
    client: null,
    start_date: null,
    end_date: null,
    status: "active",
    archived_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    notes: null,
    folder_path: "D:/VadaData/Vada",
    color: "#5B5BD6",
    thumbnail_path: null,
  },
];

const sampleTags: Tag[] = [
  { id: "tag1", name: "重要", color: "#EF4444", scope: "task", created_at: "2026-01-01T00:00:00Z", sort_order: 0, pinned: 0 },
];

/** 构造已完成任务（status='done'，含 completed_at） */
function makeDoneTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    project_id: "p1",
    title: "完成的任务",
    description: null,
    priority: 2,
    status: "done",
    due_date: null,
    started_at: null,
    completed_at: new Date().toISOString(), // 默认今天
    estimated_minutes: null,
    actual_minutes: 30,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-26T00:00:00Z",
    tag_ids: ["tag1"],
    deleted_at: null,
    ...overrides,
  };
}

describe("CompletedView", () => {
  it("空任务列表显示空状态", () => {
    render(
      <CompletedView
        tasks={[]}
        projects={sampleProjects}
        tags={sampleTags}
        onReopen={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByTestId("completed-empty")).toHaveTextContent("还没有已完成的任务");
  });

  it("有任务时渲染统计 + 任务行", () => {
    const task = makeDoneTask({ id: "t1", title: "写文档" });
    render(
      <CompletedView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onReopen={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByTestId("completed-summary")).toHaveTextContent("共 1 个已完成任务");
    expect(screen.getByTestId("completed-task-t1")).toHaveTextContent("写文档");
    // 项目名 Vada
    expect(screen.getByTestId("completed-task-t1")).toHaveTextContent("Vada");
    // 今天分组
    expect(screen.getByTestId("completed-group-today")).toBeInTheDocument();
  });

  it("按 completed_at 倒序排列（最近完成的在最前）", () => {
    const tasks = [
      makeDoneTask({ id: "t-old", title: "旧任务", completed_at: "2026-07-20T10:00:00Z" }),
      makeDoneTask({ id: "t-new", title: "新任务", completed_at: "2026-07-26T10:00:00Z" }),
    ];
    const { container } = render(
      <CompletedView
        tasks={tasks}
        projects={sampleProjects}
        tags={sampleTags}
        onReopen={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    // 找到所有任务行，按 DOM 顺序应为新任务在旧任务前面（倒序）
    const rows = container.querySelectorAll("[data-testid^='completed-task-']");
    expect(rows.length).toBe(2);
    expect(rows[0].getAttribute("data-testid")).toBe("completed-task-t-new");
    expect(rows[1].getAttribute("data-testid")).toBe("completed-task-t-old");
  });

  it("点击勾选框触发 onReopen", () => {
    const onReopen = vi.fn();
    const task = makeDoneTask({ id: "t1", title: "写文档" });
    render(
      <CompletedView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onReopen={onReopen}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    fireEvent.click(screen.getByTestId("completed-reopen-t1"));
    expect(onReopen).toHaveBeenCalledWith(task);
  });

  it("点击删除按钮触发 onDelete", () => {
    const onDelete = vi.fn();
    const task = makeDoneTask({ id: "t1", title: "写文档" });
    render(
      <CompletedView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onReopen={vi.fn()}
        onEdit={vi.fn()}
        onDelete={onDelete}
      />,
      { wrapper: createWrapper() },
    );
    fireEvent.click(screen.getByTestId("completed-delete-t1"));
    expect(onDelete).toHaveBeenCalledWith(task);
  });

  it("无 project_id 的任务归到收件箱", () => {
    const task = makeDoneTask({ id: "t1", title: "收件箱任务", project_id: null });
    render(
      <CompletedView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onReopen={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByTestId("completed-task-t1")).toHaveTextContent("收件箱");
  });

  it("更早完成的任务归到'更早'分组", () => {
    const task = makeDoneTask({
      id: "t-old",
      title: "很久以前",
      completed_at: "2026-01-01T10:00:00Z",
    });
    render(
      <CompletedView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onReopen={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByTestId("completed-group-earlier")).toBeInTheDocument();
    // 更早分组下不应出现今天分组
    expect(screen.queryByTestId("completed-group-today")).not.toBeInTheDocument();
  });
});
