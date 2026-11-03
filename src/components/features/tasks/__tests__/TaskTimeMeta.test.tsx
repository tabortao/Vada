/**
 * TaskTimeMeta 任务时间信息测试
 *
 * 需求（v2.30.1）：
 * - 未完成任务：显示开始时间（started_at）与结束时间（due_date）
 * - 未定义结束时间（due_date = null）时不显示结束时间
 * - 已完成任务：显示点击完成时写入的 completed_at
 *
 * 覆盖：
 * 1. 未完成 + 开始/结束均存在 → 两者都显示
 * 2. 未完成 + 仅有开始时间 → 不显示结束时间
 * 3. 未完成 + 开始/结束都为空 → 不渲染任何内容
 * 4. 已完成 + completed_at 存在 → 显示完成时间
 * 5. 已完成 + completed_at 为空 → 不显示（防御脏数据）
 * 6. 已取消任务按未完成处理：显示开始/结束时间，不显示完成时间
 */

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { TaskTimeMeta } from "../TaskTimeMeta";
import { formatDateTime } from "@/lib/format";
import type { Task } from "@/types/task";

const baseTask: Task = {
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
  actual_minutes: 0,
  is_favorite: false,
  inbox: false,
  created_at: "2026-07-01T00:00:00.000Z",
  updated_at: "2026-07-01T00:00:00.000Z",
  tag_ids: [],
};

describe("TaskTimeMeta - 未完成任务", () => {
  it("1. 开始时间与结束时间均存在 → 两者都显示", () => {
    render(
      <TaskTimeMeta
        task={{
          ...baseTask,
          started_at: "2026-07-02T09:00:00.000Z",
          due_date: "2026-07-15T18:00:00.000Z",
        }}
        isDone={false}
      />,
    );

    expect(screen.getByTestId("task-time-start")).toHaveTextContent(
      `开始 ${formatDateTime("2026-07-02T09:00:00.000Z")}`,
    );
    expect(screen.getByTestId("task-time-end")).toHaveTextContent(
      `结束 ${formatDateTime("2026-07-15T18:00:00.000Z")}`,
    );
  });

  it("2. 仅有开始时间 → 不显示结束时间", () => {
    render(
      <TaskTimeMeta
        task={{ ...baseTask, started_at: "2026-07-02T09:00:00.000Z", due_date: null }}
        isDone={false}
      />,
    );

    expect(screen.getByTestId("task-time-start")).toBeInTheDocument();
    expect(screen.queryByTestId("task-time-end")).not.toBeInTheDocument();
  });

  it("3. 开始/结束都未定义 → 不渲染任何时间信息", () => {
    const { container } = render(
      <TaskTimeMeta task={{ ...baseTask, started_at: null, due_date: null }} isDone={false} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId("task-time-start")).not.toBeInTheDocument();
    expect(screen.queryByTestId("task-time-end")).not.toBeInTheDocument();
  });
});

describe("TaskTimeMeta - 已完成任务", () => {
  it("4. completed_at 存在 → 显示完成时间（而不是开始/结束时间）", () => {
    render(
      <TaskTimeMeta
        task={{
          ...baseTask,
          status: "done",
          started_at: "2026-07-02T09:00:00.000Z",
          due_date: "2026-07-15T18:00:00.000Z",
          completed_at: "2026-07-10T16:30:00.000Z",
        }}
        isDone
      />,
    );

    expect(screen.getByTestId("task-time-completed")).toHaveTextContent(
      `完成 ${formatDateTime("2026-07-10T16:30:00.000Z")}`,
    );
    expect(screen.queryByTestId("task-time-start")).not.toBeInTheDocument();
    expect(screen.queryByTestId("task-time-end")).not.toBeInTheDocument();
  });

  it("5. 已完成但 completed_at 为空 → 不渲染（防御脏数据）", () => {
    const { container } = render(
      <TaskTimeMeta
        task={{ ...baseTask, status: "done", completed_at: null }}
        isDone
      />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId("task-time-completed")).not.toBeInTheDocument();
  });
});

describe("TaskTimeMeta - 已取消任务", () => {
  it("6. 已取消 → 按未完成处理，显示开始/结束时间，不显示完成时间", () => {
    render(
      <TaskTimeMeta
        task={{
          ...baseTask,
          status: "cancelled",
          started_at: "2026-07-02T09:00:00.000Z",
          due_date: "2026-07-15T18:00:00.000Z",
          completed_at: null,
        }}
        isDone={false}
      />,
    );

    expect(screen.getByTestId("task-time-start")).toBeInTheDocument();
    expect(screen.getByTestId("task-time-end")).toBeInTheDocument();
    expect(screen.queryByTestId("task-time-completed")).not.toBeInTheDocument();
  });
});
