/**
 * TaskDetailPanel 组件测试
 *
 * 覆盖：
 * - task 为 null 时不渲染
 * - 标题 / 项目徽章 / 优先级色点显示
 * - 关闭按钮触发 onClose
 * - 三个 Tab 切换正常
 * - 编辑按钮触发 onEdit
 * - Esc 关闭行为（在 Tasks.tsx 中实现，不在面板内）
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TaskDetailPanel } from "../TaskDetailPanel";
import type { Task } from "@/types/task";

// mock 依赖（避免拉起 Tauri webview / focus hook）
vi.mock("@/components/features/focus/PomodoroTimer", () => ({
  PomodoroTimer: () => <div data-testid="pomodoro-timer-stub">Pomodoro</div>,
}));
vi.mock("@/components/features/focus/FreeTimer", () => ({
  FreeTimer: () => <div data-testid="free-timer-stub">Free</div>,
}));
vi.mock("@/components/features/attachments/AttachmentPanel", () => ({
  AttachmentPanel: ({ projectId, taskId }: { projectId: string; taskId?: string | null }) => (
    <div data-testid="attachment-panel-stub" data-project={projectId} data-task={taskId ?? ""}>
      Attachments
    </div>
  ),
}));

const sampleTask: Task = {
  id: "t1",
  project_id: "p1",
  title: "写周报",
  description: "本周完成 M3-C",
  priority: 1,
  status: "doing",
  due_date: "2026-07-15T00:00:00.000Z",
  started_at: null,
  completed_at: null,
  estimated_minutes: 60,
  actual_minutes: 30,
  is_favorite: false,
  inbox: false,
  created_at: "2026-07-08T00:00:00.000Z",
  updated_at: "2026-07-08T00:00:00.000Z",
  tag_ids: [],
};

describe("TaskDetailPanel", () => {
  it("task 为 null 时不渲染", () => {
    const { container } = render(
      <TaskDetailPanel task={null} onClose={() => {}} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("渲染标题 / 项目徽章 / 关闭按钮", () => {
    render(
      <TaskDetailPanel
        task={sampleTask}
        projectName="Vada"
        onClose={() => {}}
      />,
    );
    expect(screen.getByTestId("task-detail-panel")).toBeInTheDocument();
    expect(screen.getByTestId("task-detail-title")).toHaveTextContent("写周报");
    expect(screen.getByText("Vada")).toBeInTheDocument();
  });

  it("无项目时显示「收件箱」", () => {
    const inboxTask: Task = { ...sampleTask, project_id: null };
    render(
      <TaskDetailPanel task={inboxTask} onClose={() => {}} />,
    );
    expect(screen.getByText("收件箱")).toBeInTheDocument();
  });

  it("关闭按钮触发 onClose", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={onClose} />);
    await user.click(screen.getByTestId("task-detail-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("遮罩点击触发 onClose", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={onClose} />);
    await user.click(screen.getByTestId("task-detail-overlay"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("编辑按钮触发 onEdit 并传递任务对象", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    render(
      <TaskDetailPanel task={sampleTask} onClose={() => {}} onEdit={onEdit} />,
    );
    await user.click(screen.getByTestId("task-detail-edit"));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit.mock.calls[0][0].id).toBe("t1");
  });

  it("三个 Tab 默认显示「专注」", () => {
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />);
    expect(screen.getByTestId("pomodoro-timer-stub")).toBeInTheDocument();
    expect(screen.getByTestId("free-timer-stub")).toBeInTheDocument();
  });

  it("切换到「附件」Tab 显示 AttachmentPanel（无项目时显示提示）", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />);
    await user.click(screen.getByTestId("tab-attachments"));
    expect(screen.getByTestId("attachment-panel-stub")).toBeInTheDocument();
    expect(screen.getByTestId("attachment-panel-stub").getAttribute("data-project")).toBe("p1");
    expect(screen.getByTestId("attachment-panel-stub").getAttribute("data-task")).toBe("t1");
  });

  it("无项目时「附件」Tab 显示「需先关联项目」", async () => {
    const inboxTask: Task = { ...sampleTask, project_id: null };
    const user = userEvent.setup();
    render(<TaskDetailPanel task={inboxTask} onClose={() => {}} />);
    await user.click(screen.getByTestId("tab-attachments"));
    expect(screen.getByText(/需先关联项目/)).toBeInTheDocument();
  });

  it("切换到「详情」Tab 显示描述", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />);
    await user.click(screen.getByTestId("tab-details"));
    expect(screen.getByTestId("task-detail-description")).toHaveTextContent("本周完成 M3-C");
  });

  it("已完成任务标题加删除线", () => {
    const doneTask: Task = { ...sampleTask, status: "done" };
    render(<TaskDetailPanel task={doneTask} onClose={() => {}} />);
    expect(screen.getByTestId("task-detail-title")).toHaveClass("line-through");
  });
});
