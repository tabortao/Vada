/**
 * TaskComments 组件测试（v2.30.0）
 *
 * 覆盖：列表展示、空状态、提交与快捷提交、删除、超过 3 条折叠与「显示更多」
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { TaskComments } from "../TaskComments";
import type { TaskComment } from "@/types/taskComment";

const mockMutate = vi.fn();
const mockDelete = vi.fn();
const state = {
  comments: [] as TaskComment[],
  isLoading: false,
  isPending: false,
};

vi.mock("@/hooks/useTaskComments", () => ({
  useTaskComments: () => ({ data: state.comments, isLoading: state.isLoading }),
  useCreateTaskComment: () => ({
    mutate: (input: unknown, opts?: { onSuccess?: () => void }) => {
      mockMutate(input);
      opts?.onSuccess?.();
    },
    isPending: state.isPending,
  }),
  useDeleteTaskComment: () => ({
    mutate: (...args: unknown[]) => mockDelete(...args),
    isPending: false,
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function makeComment(id: string, content: string): TaskComment {
  return {
    id,
    task_id: "t1",
    content,
    created_at: "2026-10-21T10:00:00+08:00",
  };
}

beforeEach(() => {
  mockMutate.mockReset();
  mockDelete.mockReset();
  state.comments = [];
  state.isLoading = false;
  state.isPending = false;
});

describe("TaskComments", () => {
  it("展示评论数量与全部评论", () => {
    state.comments = [makeComment("c1", "第一条评论"), makeComment("c2", "第二条评论")];
    render(<TaskComments taskId="t1" />);

    expect(screen.getByText("评论（2）")).toBeInTheDocument();
    const items = screen.getAllByTestId("task-comment-item");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("第一条评论");
    expect(items[1]).toHaveTextContent("第二条评论");
  });

  it("无评论时显示空状态", () => {
    render(<TaskComments taskId="t1" />);
    expect(screen.getByTestId("task-comments-empty")).toHaveTextContent(
      "暂无评论",
    );
    expect(screen.queryByTestId("task-comments-list")).toBeNull();
  });

  it("提交时去除首尾空白并清空输入框", async () => {
    render(<TaskComments taskId="t1" />);
    const input = screen.getByTestId("task-comment-input");
    fireEvent.change(input, { target: { value: "  写得很清楚  " } });
    fireEvent.click(screen.getByTestId("task-comment-submit"));

    expect(mockMutate).toHaveBeenCalledWith({
      task_id: "t1",
      content: "写得很清楚",
    });
    await waitFor(() => expect(input).toHaveValue(""));
  });

  it("空内容时提交按钮禁用", () => {
    render(<TaskComments taskId="t1" />);
    expect(screen.getByTestId("task-comment-submit")).toBeDisabled();

    fireEvent.change(screen.getByTestId("task-comment-input"), {
      target: { value: "   " },
    });
    expect(screen.getByTestId("task-comment-submit")).toBeDisabled();
    fireEvent.click(screen.getByTestId("task-comment-submit"));
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("Ctrl + Enter 快捷提交", () => {
    render(<TaskComments taskId="t1" />);
    const input = screen.getByTestId("task-comment-input");
    fireEvent.change(input, { target: { value: "快捷评论" } });
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });

    expect(mockMutate).toHaveBeenCalledWith({
      task_id: "t1",
      content: "快捷评论",
    });
  });

  it("仅按 Enter 不提交（允许换行）", () => {
    render(<TaskComments taskId="t1" />);
    const input = screen.getByTestId("task-comment-input");
    fireEvent.change(input, { target: { value: "多行评论" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("点击删除按钮调用删除", () => {
    state.comments = [makeComment("c1", "待删除评论")];
    render(<TaskComments taskId="t1" />);

    fireEvent.click(screen.getByTestId("task-comment-delete-c1"));

    expect(mockDelete).toHaveBeenCalledWith(
      { id: "c1", taskId: "t1" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("3 条评论时全部展示，不显示「显示更多」", () => {
    state.comments = [
      makeComment("c1", "第一条"),
      makeComment("c2", "第二条"),
      makeComment("c3", "第三条"),
    ];
    render(<TaskComments taskId="t1" />);

    expect(screen.getAllByTestId("task-comment-item")).toHaveLength(3);
    expect(screen.queryByTestId("task-comments-show-more")).toBeNull();
  });

  it("超过 3 条时只展示最新 3 条，点击「显示更多」展开更早评论", () => {
    state.comments = [
      makeComment("c1", "第一条"),
      makeComment("c2", "第二条"),
      makeComment("c3", "第三条"),
      makeComment("c4", "第四条"),
    ];
    render(<TaskComments taskId="t1" />);

    // 默认折叠：保留最新 3 条（c2 / c3 / c4）
    expect(screen.getAllByTestId("task-comment-item")).toHaveLength(3);
    expect(screen.queryByText("第一条")).toBeNull();
    expect(screen.getByText("显示更多（1 条）")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("task-comments-show-more"));

    // 展开后显示全部 4 条，按钮消失
    expect(screen.getAllByTestId("task-comment-item")).toHaveLength(4);
    expect(screen.getByText("第一条")).toBeInTheDocument();
    expect(screen.queryByTestId("task-comments-show-more")).toBeNull();
  });
});
