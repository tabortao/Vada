/** 任务详情「关联文档」测试（v2.29.0）：展示、跳转、取消关联、管理对话框 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

import { TaskLinkedDocs } from "../TaskLinkedDocs";
import type { Task } from "@/types/task";

const mockUnlink = vi.fn();
const mockUnlinkAsync = vi.fn().mockResolvedValue(undefined);
const mockLinkAsync = vi.fn().mockResolvedValue(undefined);

const state = {
  linked: [] as { doc_id: string; title: string; project_id: string; updated_at: string }[],
  docs: [] as { id: string; title: string }[],
};

vi.mock("@/hooks/useProjectDocs", () => ({
  useTaskDocLinks: () => ({ data: state.linked }),
  useProjectDocs: () => ({ data: state.docs }),
  useLinkDocTask: () => ({ mutateAsync: mockLinkAsync }),
  useUnlinkDocTask: () => ({ mutate: mockUnlink, mutateAsync: mockUnlinkAsync }),
}));

const task = {
  id: "t1",
  project_id: "p1",
  title: "确认海绵城市验收条件",
  description: null,
  priority: 1,
  status: "doing",
  due_date: null,
  started_at: null,
  completed_at: null,
  estimated_minutes: null,
  actual_minutes: null,
  is_favorite: false,
  inbox: false,
  created_at: "2026-10-20T00:00:00Z",
  updated_at: "2026-10-20T00:00:00Z",
  tag_ids: [],
} as Task;

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location">{loc.pathname + loc.search}</div>;
}

function renderPanel() {
  return render(
    <MemoryRouter initialEntries={["/tasks"]}>
      <TaskLinkedDocs task={task} />
      <LocationProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockUnlink.mockReset();
  mockUnlinkAsync.mockReset().mockResolvedValue(undefined);
  mockLinkAsync.mockReset().mockResolvedValue(undefined);
  state.linked = [
    {
      doc_id: "d1",
      title: "验收条件",
      project_id: "p1",
      updated_at: "2026-10-20T10:00:00Z",
    },
  ];
  state.docs = [
    { id: "d1", title: "验收条件" },
    { id: "d2", title: "交付目标" },
  ];
});

describe("TaskLinkedDocs", () => {
  it("渲染已关联文档及数量", () => {
    renderPanel();
    expect(screen.getByText("关联文档（1）")).toBeInTheDocument();
    expect(screen.getByText("验收条件")).toBeInTheDocument();
  });

  it("点击文档跳转到项目文档页", () => {
    renderPanel();
    fireEvent.click(screen.getByTitle("打开项目文档页面"));
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/projects/p1?tab=docs&doc=d1",
    );
  });

  it("取消关联调用 unlink", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("task-linked-doc-unlink-d1"));
    expect(mockUnlink).toHaveBeenCalledWith({ doc_id: "d1", task_id: "t1" });
  });

  it("管理对话框中可建立 / 取消关联", async () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("task-linked-docs-open"));
    expect(screen.getByTestId("task-doc-link-dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("task-doc-toggle-d2"));
    await waitFor(() =>
      expect(mockLinkAsync).toHaveBeenCalledWith({ doc_id: "d2", task_id: "t1" }),
    );

    fireEvent.click(screen.getByTestId("task-doc-toggle-d1"));
    await waitFor(() =>
      expect(mockUnlinkAsync).toHaveBeenCalledWith({ doc_id: "d1", task_id: "t1" }),
    );
  });

  it("无关联时显示空状态", () => {
    state.linked = [];
    renderPanel();
    expect(screen.getByTestId("task-linked-docs-empty")).toBeInTheDocument();
  });
});
