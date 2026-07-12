/**
 * TaskDetailPanel 组件测试
 *
 * 覆盖：
 * - task 为 null 时不渲染
 * - 标题 / 项目徽章 / 优先级色点显示
 * - 关闭按钮触发 onClose
 * - Tab 切换正常（工作区 / 详情）
 * - 编辑按钮触发 onEdit
 * - 工作区 Tab：附件 + 专注启动器（两图标）
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TaskDetailPanel } from "../TaskDetailPanel";
import type { Task } from "@/types/task";

const mockStartFocus = vi.fn().mockResolvedValue({ id: "s1" });
const mockCloseFloatingBall = vi.fn();
const mockSendFloatingBallState = vi.fn();

// mock 依赖（避免拉起 Tauri webview / focus hook / 设置 hook / 悬浮球）
vi.mock("@/components/features/attachments/AttachmentPanel", () => ({
  AttachmentPanel: ({ projectId, taskId }: { projectId: string; taskId?: string | null }) => (
    <div data-testid="attachment-panel-stub" data-project={projectId} data-task={taskId ?? ""}>
      Attachments
    </div>
  ),
}));

vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => ({ data: { current_session: null } }),
  useStartFocus: () => ({ mutateAsync: mockStartFocus, isPending: false }),
  useStopFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  usePauseFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useResumeFocus: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useTaskTimeline: () => ({ data: [] }),
}));

vi.mock("@/hooks/useProjects", () => ({
  useProject: (id: string | undefined) => ({
    data: id
      ? {
          id: "p1",
          name: "Vada",
          notes: "项目描述测试",
          folder_path: "D:/VadaData/Vada",
        }
      : undefined,
  }),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: { pomodoro_default_minutes: 25 } }),
}));

vi.mock("@/hooks/useTasks", () => ({
  useSetTaskStatus: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateTask: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
}));

vi.mock("@/hooks/useSubTasks", () => ({
  useSubTasks: () => ({ data: [] }),
  useCreateSubTask: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteSubTask: () => ({ mutate: vi.fn(), isPending: false }),
  useToggleSubTask: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateSubTask: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/lib/floatingBall", () => ({
  closeFloatingBall: (...args: unknown[]) => mockCloseFloatingBall(...args),
  sendFloatingBallState: (...args: unknown[]) => mockSendFloatingBallState(...args),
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
    // Header 的项目 Badge 显示 "Vada"（forceMount 后 Details Tab 中也有项目名称，改用 getAllByText）
    expect(screen.getAllByText("Vada").length).toBeGreaterThan(0);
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

  it("工作区 Tab 默认显示：描述 + 附件 + 专注启动器（番茄钟 / 自由计时）", () => {
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />);
    // 描述在工作区 Tab 顶部
    expect(screen.getByTestId("workspace-description-text")).toHaveTextContent("本周完成 M3-C");
    expect(screen.getByTestId("attachment-panel-stub")).toBeInTheDocument();
    expect(screen.getByTestId("focus-launcher")).toBeInTheDocument();
    expect(screen.getByTestId("focus-launcher-pomodoro")).toBeInTheDocument();
    expect(screen.getByTestId("focus-launcher-free")).toBeInTheDocument();
  });

  it("无项目时（收件箱）显示专注启动器", () => {
    const inboxTask: Task = { ...sampleTask, project_id: null };
    render(<TaskDetailPanel task={inboxTask} onClose={() => {}} />);
    // 收件箱任务也显示专注启动器
    expect(screen.getByTestId("focus-launcher")).toBeInTheDocument();
  });

  it("详情 Tab 不再显示任务描述（已移到工作区 Tab）", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />);
    await user.click(screen.getByTestId("tab-details"));
    // 详情 Tab 不再有描述区块
    expect(screen.queryByTestId("task-detail-description")).toBeNull();
  });

  it("详情 Tab 状态下拉显示当前状态", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />);
    await user.click(screen.getByTestId("tab-details"));
    expect(screen.getByTestId("task-status-select")).toBeInTheDocument();
  });

  it("已完成任务标题加删除线", () => {
    const doneTask: Task = { ...sampleTask, status: "done" };
    render(<TaskDetailPanel task={doneTask} onClose={() => {}} />);
    expect(screen.getByTestId("task-detail-title")).toHaveClass("line-through");
  });

  it("点击专注启动器 - 番茄钟图标调用 focus_start（后端弹悬浮球）", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />);
    await user.click(screen.getByTestId("focus-launcher-pomodoro"));
    expect(mockStartFocus).toHaveBeenCalledWith({ task_id: "t1", mode: "pomodoro" });
  });

  it("点击专注启动器 - 自由计时图标调用 focus_start（后端弹悬浮球）", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={sampleTask} onClose={() => {}} />);
    await user.click(screen.getByTestId("focus-launcher-free"));
    expect(mockStartFocus).toHaveBeenCalledWith({ task_id: "t1", mode: "free" });
  });
});
