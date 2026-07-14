/**
 * CalendarAgendaView 组件测试（v2.6.12 / T-1061）
 *
 * 覆盖：
 * - 任务按天分组
 * - 无任务日期不显示
 * - 同日多任务按时间排序
 * - 有时间任务显示时间，无时间任务不显示
 * - 任务点击触发 onOpenDetail
 * - 今天日期显示「今天」相对标签
 * - 空任务显示「暂无任务」
 * - 已完成任务 line-through
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarAgendaView } from "../CalendarAgendaView";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    project_id: "p1",
    title: "T1",
    description: null,
    priority: 2,
    status: "todo",
    due_date: "2026-07-15T08:00:00.000Z",
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    tag_ids: [],
    ...overrides,
  };
}

const projects: Project[] = [
  { id: "p1", name: "P1", code: null, type: "other", phase: "doing", client: null, start_date: null, end_date: null, status: "active", archived_at: null, notes: null, folder_path: "D:/x", color: "#5B5BD6", created_at: "", updated_at: "" },
];

describe("CalendarAgendaView (v2.6.12)", () => {
  it("任务按天分组", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", title: "A" }),
      makeTask({ id: "t2", due_date: "2026-07-15T12:00:00.000Z", title: "B" }),
      makeTask({ id: "t3", due_date: "2026-07-20T08:00:00.000Z", title: "C" }),
    ];
    render(<CalendarAgendaView tasks={tasks} projects={projects} />);
    expect(screen.getByTestId("cal-agenda-day-2026-07-15")).toBeInTheDocument();
    expect(screen.getByTestId("cal-agenda-day-2026-07-20")).toBeInTheDocument();
  });

  it("无任务日期不显示分组", () => {
    const tasks = [makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" })];
    render(<CalendarAgendaView tasks={tasks} projects={projects} />);
    // 7-16 没有任务，不应有该天的分组
    expect(screen.queryByTestId("cal-agenda-day-2026-07-16")).not.toBeInTheDocument();
  });

  it("空任务列表显示「暂无任务」", () => {
    render(<CalendarAgendaView tasks={[]} projects={projects} />);
    expect(screen.getByText("暂无任务")).toBeInTheDocument();
  });

  it("有时间的任务显示时间文本", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", title: "晨跑" });
    render(<CalendarAgendaView tasks={[t]} projects={projects} />);
    const btn = screen.getByTestId("cal-agenda-task-t1");
    // 应含 HH:mm
    expect(btn.textContent).toMatch(/\d{2}:\d{2}/);
    expect(btn.textContent).toContain("晨跑");
  });

  it("无时间的任务不显示时间", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15", title: "全天" });
    render(<CalendarAgendaView tasks={[t]} projects={projects} />);
    const btn = screen.getByTestId("cal-agenda-task-t1");
    expect(btn.textContent).not.toMatch(/\d{2}:\d{2}/);
    expect(btn.textContent).toContain("全天");
  });

  it("点击任务触发 onOpenDetail", async () => {
    const onEdit = vi.fn();
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    render(
      <CalendarAgendaView
        tasks={[t]}
        projects={projects}
        onEdit={onEdit}
        onOpenDetail={onOpenDetail}
      />
    );
    await user.click(screen.getByTestId("cal-agenda-task-t1"));
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("没有 onOpenDetail 时回退到 onEdit", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    render(<CalendarAgendaView tasks={[t]} projects={projects} onEdit={onEdit} />);
    await user.click(screen.getByTestId("cal-agenda-task-t1"));
    expect(onEdit).toHaveBeenCalledWith("t1");
  });

  it("今天日期显示「今天」相对标签", () => {
    const today = new Date();
    const t = makeTask({ id: "t1", due_date: today.toISOString(), title: "今日" });
    render(<CalendarAgendaView tasks={[t]} projects={projects} />);
    expect(screen.getByText("今天")).toBeInTheDocument();
  });

  it("已完成任务 line-through", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", title: "Done", status: "done" });
    render(<CalendarAgendaView tasks={[t]} projects={projects} />);
    const btn = screen.getByTestId("cal-agenda-task-t1");
    expect(btn.className).toMatch(/line-through/);
  });

  it("同日多任务按时间排序", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T12:00:00.000Z", title: "B-12" }),
      makeTask({ id: "t2", due_date: "2026-07-15T08:00:00.000Z", title: "A-8" }),
    ];
    render(<CalendarAgendaView tasks={tasks} projects={projects} />);
    const day = screen.getByTestId("cal-agenda-day-2026-07-15");
    const buttons = day.querySelectorAll('[data-testid^="cal-agenda-task-"]');
    expect(buttons[0].getAttribute("data-testid")).toBe("cal-agenda-task-t2");
    expect(buttons[1].getAttribute("data-testid")).toBe("cal-agenda-task-t1");
  });
});
