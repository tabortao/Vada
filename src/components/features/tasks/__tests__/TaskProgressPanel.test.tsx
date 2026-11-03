/**
 * TaskProgressPanel 组件测试（v2.30.7）
 *
 * 覆盖：
 * 1. 空状态（还没有进展记录）
 * 2. 进展列表新 → 旧展示 + 条数
 * 3. 输入进展回车 → 调 create（task_id + content + 当前进度）+ 成功后清空输入框
 * 4. 每条进展显示写下时的百分比
 * 5. 进度条拖动松手 → 调 task_update 保存 progress
 * 6. 输入内容后点击发送图标 → 调 create
 * 7. 悬浮「编辑」→ 原地输入框 → Enter 保存 → 调 update
 * 8. 悬浮「删除」→ 调 delete
 * 9. 已完成任务进度固定 100%，滑杆与数字输入禁用
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { TaskProgressPanel } from "../TaskProgressPanel";
import type { Task } from "@/types/task";
import type { TaskProgressLog } from "@/types/taskProgressLog";

const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockUpdateTask = vi.fn();
const mockSetStatus = vi.fn();
const state = {
  logs: [] as TaskProgressLog[],
  isLoading: false,
};

vi.mock("@/hooks/useTaskProgressLogs", () => ({
  useTaskProgressLogs: () => ({ data: state.logs, isLoading: state.isLoading }),
  useCreateTaskProgressLog: () => ({
    mutate: (input: unknown, opts?: { onSuccess?: () => void }) => {
      mockCreate(input);
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
  useUpdateTaskProgressLog: () => ({
    mutate: (...args: unknown[]) => mockUpdate(...args),
    isPending: false,
  }),
  useDeleteTaskProgressLog: () => ({
    mutate: (...args: unknown[]) => mockDelete(...args),
    isPending: false,
  }),
}));

vi.mock("@/hooks/useTasks", () => ({
  useUpdateTask: () => ({
    mutate: (...args: unknown[]) => mockUpdateTask(...args),
    isPending: false,
  }),
  useSetTaskStatus: () => ({
    mutate: (...args: unknown[]) => mockSetStatus(...args),
    isPending: false,
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    project_id: null,
    title: "测试任务",
    description: null,
    priority: 2,
    status: "todo",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: null,
    is_favorite: false,
    inbox: true,
    created_at: "2026-10-01T09:00:00+08:00",
    updated_at: "2026-10-01T09:00:00+08:00",
    tag_ids: [],
    progress: 30,
    ...overrides,
  };
}

function makeLog(
  id: string,
  content: string,
  createdAt = "2026-10-27T21:30:00+08:00",
  progress = 40,
): TaskProgressLog {
  return {
    id,
    task_id: "t1",
    content,
    progress,
    created_at: createdAt,
    updated_at: createdAt,
  };
}

beforeEach(() => {
  mockCreate.mockReset();
  mockUpdate.mockReset();
  mockDelete.mockReset();
  mockUpdateTask.mockReset();
  mockSetStatus.mockReset();
  state.logs = [];
  state.isLoading = false;
});

describe("TaskProgressPanel - 活动时间线", () => {
  it("无进展时显示空状态", () => {
    render(<TaskProgressPanel task={makeTask()} />);
    expect(screen.getByTestId("task-progress-empty")).toHaveTextContent("还没有进展记录");
    expect(screen.queryByTestId("task-progress-list")).not.toBeInTheDocument();
  });

  it("展示进展列表（后端已按新 → 旧排序）与条数", () => {
    state.logs = [
      makeLog("l2", "第二天进展", "2026-10-28T20:00:00+08:00"),
      makeLog("l1", "第一天进展", "2026-10-27T21:30:00+08:00"),
    ];
    render(<TaskProgressPanel task={makeTask()} />);

    expect(screen.getByTestId("task-progress-count")).toHaveTextContent("2 条");
    const items = screen.getAllByTestId(/task-progress-item-/);
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("第二天进展");
    expect(items[1]).toHaveTextContent("第一天进展");
  });

  it("输入进展后回车 → 调 create 并清空输入框", () => {
    render(<TaskProgressPanel task={makeTask()} />);
    const input = screen.getByTestId("task-progress-input");
    fireEvent.change(input, { target: { value: "  完成了接口联调  " } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(mockCreate).toHaveBeenCalledWith({
      task_id: "t1",
      content: "完成了接口联调",
      progress: 30,
    });
    expect(input).toHaveValue("");
  });

  it("每条进展展示写下时的百分比", () => {
    state.logs = [
      makeLog("l2", "第二天进展", "2026-10-28T20:00:00+08:00", 60),
      makeLog("l1", "第一天进展", "2026-10-27T21:30:00+08:00", 25),
    ];
    render(<TaskProgressPanel task={makeTask()} />);

    expect(screen.getByTestId("task-progress-log-percent-l2")).toHaveTextContent("60%");
    expect(screen.getByTestId("task-progress-log-percent-l1")).toHaveTextContent("25%");
  });

  it("点击发送图标保存进展", () => {
    render(<TaskProgressPanel task={makeTask()} />);
    const input = screen.getByTestId("task-progress-input");
    fireEvent.change(input, { target: { value: "今天推进了 UI" } });
    fireEvent.click(screen.getByTestId("task-progress-submit"));

    expect(mockCreate).toHaveBeenCalledWith({
      task_id: "t1",
      content: "今天推进了 UI",
      progress: 30,
    });
  });

  it("空内容时发送按钮禁用且不触发 create", () => {
    render(<TaskProgressPanel task={makeTask()} />);
    const submit = screen.getByTestId("task-progress-submit");
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("悬浮「编辑」→ 原地修改 → Enter 保存", () => {
    state.logs = [makeLog("l1", "原始进展")];
    render(<TaskProgressPanel task={makeTask()} />);

    fireEvent.click(screen.getByTestId("task-progress-edit-l1"));
    const editInput = screen.getByTestId("task-progress-edit-input-l1");
    fireEvent.change(editInput, { target: { value: "修改后的进展" } });
    fireEvent.keyDown(editInput, { key: "Enter" });

    expect(mockUpdate).toHaveBeenCalledWith(
      { id: "l1", content: "修改后的进展" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("悬浮「删除」→ 调 delete", () => {
    state.logs = [makeLog("l1", "待删除进展")];
    render(<TaskProgressPanel task={makeTask()} />);

    fireEvent.click(screen.getByTestId("task-progress-delete-l1"));
    expect(mockDelete).toHaveBeenCalledWith("l1", expect.objectContaining({ onSuccess: expect.any(Function) }));
  });
});

describe("TaskProgressPanel - 进度条", () => {
  it("初始显示任务当前进度", () => {
    render(<TaskProgressPanel task={makeTask({ progress: 42 })} />);
    expect(screen.getByTestId("task-progress-value")).toHaveValue(42);
    expect(screen.getByTestId("task-progress-slider")).toHaveValue("42");
  });

  it("拖动进度条松手 → 调 task_update 保存 progress", () => {
    render(<TaskProgressPanel task={makeTask({ progress: 30 })} />);
    const slider = screen.getByTestId("task-progress-slider");
    fireEvent.change(slider, { target: { value: "60" } });
    fireEvent.pointerUp(slider);

    expect(mockUpdateTask).toHaveBeenCalledWith({
      id: "t1",
      input: { progress: 60 },
    });
  });

  it("数字输入回车（失焦）→ 调 task_update 保存 progress，并 clamp 越界值", () => {
    render(<TaskProgressPanel task={makeTask({ progress: 30 })} />);
    const value = screen.getByTestId("task-progress-value");
    fireEvent.change(value, { target: { value: "120" } });
    fireEvent.blur(value);

    expect(mockUpdateTask).toHaveBeenCalledWith({
      id: "t1",
      input: { progress: 100 },
    });
  });

  it("已完成任务进度固定 100%，滑杆与数字输入禁用", () => {
    render(<TaskProgressPanel task={makeTask({ status: "done", progress: 30 })} />);

    expect(screen.getByTestId("task-progress-slider")).toHaveValue("100");
    expect(screen.getByTestId("task-progress-slider")).toBeDisabled();
    expect(screen.getByTestId("task-progress-value")).toBeDisabled();
    expect(screen.getByTestId("task-progress-done-hint")).toHaveTextContent("100%");
  });

  it("进度拖到 100% → 自动把任务标记为已完成", () => {
    render(<TaskProgressPanel task={makeTask({ progress: 30 })} />);
    const slider = screen.getByTestId("task-progress-slider");
    fireEvent.change(slider, { target: { value: "100" } });
    fireEvent.pointerUp(slider);

    expect(mockUpdateTask).toHaveBeenCalledWith({ id: "t1", input: { progress: 100 } });
    expect(mockSetStatus).toHaveBeenCalledWith({ id: "t1", status: "done" });
  });

  it("进度未到 100% 时不自动完成任务", () => {
    render(<TaskProgressPanel task={makeTask({ progress: 30 })} />);
    const slider = screen.getByTestId("task-progress-slider");
    fireEvent.change(slider, { target: { value: "80" } });
    fireEvent.pointerUp(slider);

    expect(mockUpdateTask).toHaveBeenCalledWith({ id: "t1", input: { progress: 80 } });
    expect(mockSetStatus).not.toHaveBeenCalled();
  });

  it("已完成任务不会重复触发完成状态", () => {
    render(<TaskProgressPanel task={makeTask({ status: "done", progress: 100 })} />);
    const value = screen.getByTestId("task-progress-value");
    fireEvent.blur(value);

    expect(mockSetStatus).not.toHaveBeenCalled();
  });
});
