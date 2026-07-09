/**
 * KanbanView 组件测试
 *
 * 覆盖：
 * - 默认渲染 4 个列：待办 / 进行中 / 已完成 / 已取消
 * - 任务按 status 分到对应列
 * - 点击任务回调触发
 * - 空状态时显示"无任务"
 * - 拖拽卡片到不同列触发 onMoveStatus
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanView } from "../KanbanView";
import type { Task } from "@/types/task";

const baseTask: Task = {
  id: "t1",
  project_id: "p1",
  title: "设计入口",
  description: null,
  priority: 1,
  status: "todo",
  due_date: "2026-07-15T00:00:00.000Z",
  started_at: null,
  completed_at: null,
  estimated_minutes: null,
  actual_minutes: 0,
  is_favorite: false,
  inbox: false,
  created_at: "2026-07-08T00:00:00.000Z",
  updated_at: "2026-07-08T00:00:00.000Z",
  tag_ids: [],
};

const sample: Task[] = [
  { ...baseTask, id: "t1", status: "todo", title: "任务1-待办" },
  { ...baseTask, id: "t2", status: "todo", title: "任务2-待办" },
  { ...baseTask, id: "t3", status: "doing", title: "任务3-进行中" },
  { ...baseTask, id: "t4", status: "done", title: "任务4-已完成" },
  { ...baseTask, id: "t5", status: "cancelled", title: "任务5-已取消" },
];

describe("KanbanView", () => {
  it("渲染 4 个列标题", () => {
    render(<KanbanView tasks={sample} />);
    expect(screen.getByText("待办")).toBeInTheDocument();
    expect(screen.getByText("进行中")).toBeInTheDocument();
    expect(screen.getByText("已完成")).toBeInTheDocument();
    expect(screen.getByText("已取消")).toBeInTheDocument();
  });

  it("把任务按 status 分发到对应列", () => {
    render(<KanbanView tasks={sample} />);
    // 待办列：2 个
    const todoCol = screen.getByTestId("kanban-col-todo");
    expect(within(todoCol).getByText("任务1-待办")).toBeInTheDocument();
    expect(within(todoCol).getByText("任务2-待办")).toBeInTheDocument();
    expect(within(todoCol).getByText("2")).toBeInTheDocument();

    // 进行中：1 个
    const doingCol = screen.getByTestId("kanban-col-doing");
    expect(within(doingCol).getByText("任务3-进行中")).toBeInTheDocument();
    expect(within(doingCol).getByText("1")).toBeInTheDocument();

    // 已完成：1 个
    const doneCol = screen.getByTestId("kanban-col-done");
    expect(within(doneCol).getByText("任务4-已完成")).toBeInTheDocument();
  });

  it("点击'完成'按钮触发 onComplete", async () => {
    const onComplete = vi.fn();
    const user = userEvent.setup();
    render(<KanbanView tasks={sample} onComplete={onComplete} />);

    // 找到任务1-待办 的完成按钮
    const card1 = screen.getByTestId("kanban-card-t1");
    const completeBtn = within(card1).getByRole("button", { name: /完成/ });
    await user.click(completeBtn);

    expect(onComplete).toHaveBeenCalledWith("t1");
  });

  it("点击卡片触发 onOpenDetail", async () => {
    const onOpenDetail = vi.fn();
    const onEdit = vi.fn();
    const user = userEvent.setup();
    render(
      <KanbanView
        tasks={sample}
        onEdit={onEdit}
        onOpenDetail={onOpenDetail}
      />,
    );

    const card = screen.getByTestId("kanban-card-t1");
    await user.click(within(card).getByText("任务1-待办"));

    expect(onOpenDetail).toHaveBeenCalledWith("t1");
    // 编辑应该不被触发
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("空状态显示占位文字", () => {
    render(<KanbanView tasks={[]} />);
    expect(screen.getByText(/没有任务/)).toBeInTheDocument();
  });

  it("拖拽卡片到不同列触发 onMoveStatus", () => {
    const onMoveStatus = vi.fn();
    render(<KanbanView tasks={sample} onMoveStatus={onMoveStatus} />);

    // 模拟拖拽 t1（待办列）→ 进行中列
    const card = screen.getByTestId("kanban-card-t1");
    fireEvent.dragStart(card, {
      dataTransfer: { setData: vi.fn(), effectAllowed: "move" },
    });
    const doingCol = screen.getByTestId("kanban-col-doing");
    // jsdom 的 dataTransfer.getData 默认返回空字符串，需通过 onDrop 直接构造
    // 这里用 mock dataTransfer 验证 onDrop 读取 getData("text/plain")
    const dt = { getData: vi.fn().mockReturnValue("t1"), dropEffect: "move" };
    fireEvent.drop(doingCol, { dataTransfer: dt });

    expect(onMoveStatus).toHaveBeenCalledWith("t1", "doing");
  });

  it("未传 onMoveStatus 时卡片不可拖拽", () => {
    render(<KanbanView tasks={sample} />);
    const card = screen.getByTestId("kanban-card-t1");
    expect(card).not.toHaveAttribute("draggable", "true");
  });
});
