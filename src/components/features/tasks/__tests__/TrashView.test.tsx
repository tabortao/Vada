/**
 * TrashView 组件测试（v2.18.0）
 *
 * 覆盖：
 * - 空任务列表 → 显示"垃圾桶是空的"
 * - 有任务 → 渲染统计 + 清空按钮 + 任务行（含项目名、标签、删除时间）
 * - 按 deleted_at 倒序排列（最近删除的在最前）
 * - 点击恢复按钮 → onRestore 回调
 * - 点击永久删除按钮 → onPurge 回调
 * - 点击清空垃圾桶按钮 → onPurgeAll 回调
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import type { ReactNode } from "react";

import { TrashView } from "../TrashView";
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

/** 构造已删除任务（deleted_at 非空） */
function makeTrashedTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    project_id: "p1",
    title: "已删除的任务",
    description: null,
    priority: 2,
    status: "todo",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-26T00:00:00Z",
    tag_ids: ["tag1"],
    deleted_at: new Date().toISOString(), // 默认今天
    ...overrides,
  };
}

describe("TrashView", () => {
  it("空任务列表显示空状态", () => {
    render(
      <TrashView
        tasks={[]}
        projects={sampleProjects}
        tags={sampleTags}
        onRestore={vi.fn()}
        onPurge={vi.fn()}
        onPurgeAll={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByTestId("trash-empty")).toHaveTextContent("垃圾桶是空的");
    // 空状态时不显示清空按钮
    expect(screen.queryByTestId("trash-purge-all-btn")).not.toBeInTheDocument();
  });

  it("有任务时渲染统计 + 清空按钮 + 任务行", () => {
    const task = makeTrashedTask({ id: "t1", title: "废弃方案" });
    render(
      <TrashView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onRestore={vi.fn()}
        onPurge={vi.fn()}
        onPurgeAll={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByTestId("trash-summary")).toHaveTextContent("共 1 个已删除任务");
    expect(screen.getByTestId("trash-purge-all-btn")).toBeInTheDocument();
    expect(screen.getByTestId("trash-task-t1")).toHaveTextContent("废弃方案");
    expect(screen.getByTestId("trash-task-t1")).toHaveTextContent("Vada");
  });

  it("按 deleted_at 倒序排列（最近删除的在最前）", () => {
    const tasks = [
      makeTrashedTask({ id: "t-old", title: "旧删除", deleted_at: "2026-07-20T10:00:00Z" }),
      makeTrashedTask({ id: "t-new", title: "新删除", deleted_at: "2026-07-26T10:00:00Z" }),
    ];
    const { container } = render(
      <TrashView
        tasks={tasks}
        projects={sampleProjects}
        tags={sampleTags}
        onRestore={vi.fn()}
        onPurge={vi.fn()}
        onPurgeAll={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    const rows = container.querySelectorAll("[data-testid^='trash-task-']");
    expect(rows.length).toBe(2);
    expect(rows[0].getAttribute("data-testid")).toBe("trash-task-t-new");
    expect(rows[1].getAttribute("data-testid")).toBe("trash-task-t-old");
  });

  it("点击恢复按钮触发 onRestore", () => {
    const onRestore = vi.fn();
    const task = makeTrashedTask({ id: "t1", title: "废弃方案" });
    render(
      <TrashView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onRestore={onRestore}
        onPurge={vi.fn()}
        onPurgeAll={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    fireEvent.click(screen.getByTestId("trash-restore-t1"));
    expect(onRestore).toHaveBeenCalledWith(task);
  });

  it("点击永久删除按钮触发 onPurge", () => {
    const onPurge = vi.fn();
    const task = makeTrashedTask({ id: "t1", title: "废弃方案" });
    render(
      <TrashView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onRestore={vi.fn()}
        onPurge={onPurge}
        onPurgeAll={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    fireEvent.click(screen.getByTestId("trash-purge-t1"));
    expect(onPurge).toHaveBeenCalledWith(task);
  });

  it("点击清空垃圾桶按钮触发 onPurgeAll", () => {
    const onPurgeAll = vi.fn();
    const task = makeTrashedTask({ id: "t1", title: "废弃方案" });
    render(
      <TrashView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onRestore={vi.fn()}
        onPurge={vi.fn()}
        onPurgeAll={onPurgeAll}
      />,
      { wrapper: createWrapper() },
    );
    fireEvent.click(screen.getByTestId("trash-purge-all-btn"));
    expect(onPurgeAll).toHaveBeenCalled();
  });

  it("无 project_id 的任务归到收件箱", () => {
    const task = makeTrashedTask({ id: "t1", title: "收件箱任务", project_id: null });
    render(
      <TrashView
        tasks={[task]}
        projects={sampleProjects}
        tags={sampleTags}
        onRestore={vi.fn()}
        onPurge={vi.fn()}
        onPurgeAll={vi.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(screen.getByTestId("trash-task-t1")).toHaveTextContent("收件箱");
  });
});
