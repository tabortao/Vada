/**
 * CalendarAgendaView 组件测试（v2.6.12 / T-1061 / v2.6.13 增强）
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
 * - v2.6.13：倒序显示（最新任务在前）
 * - v2.6.13：右键菜单（编辑 / 复制 / 置顶 / 移动 / 删除）
 * - v2.6.13：右键菜单事件触发
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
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

  it("v2.6.13 同日多任务按时间倒序（最晚在前）", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T12:00:00.000Z", title: "B-12" }),
      makeTask({ id: "t2", due_date: "2026-07-15T08:00:00.000Z", title: "A-8" }),
    ];
    render(<CalendarAgendaView tasks={tasks} projects={projects} />);
    const day = screen.getByTestId("cal-agenda-day-2026-07-15");
    const buttons = day.querySelectorAll('[data-testid^="cal-agenda-task-"]');
    // v2.6.13：倒序 — B-12 (12:00) 在前
    expect(buttons[0].getAttribute("data-testid")).toBe("cal-agenda-task-t1");
    expect(buttons[1].getAttribute("data-testid")).toBe("cal-agenda-task-t2");
  });
});

describe("CalendarAgendaView (v2.6.13 增强)", () => {
  it("倒序显示：分组按日期倒序（最新任务在前）", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", title: "A-15" }),
      makeTask({ id: "t2", due_date: "2026-07-20T08:00:00.000Z", title: "C-20" }),
      makeTask({ id: "t3", due_date: "2026-07-18T08:00:00.000Z", title: "B-18" }),
    ];
    render(<CalendarAgendaView tasks={tasks} projects={projects} />);
    // 倒序：7-20 在前，7-15 在后
    const days = screen.getAllByTestId(/^cal-agenda-day-/);
    expect(days[0].getAttribute("data-testid")).toBe("cal-agenda-day-2026-07-20");
    expect(days[1].getAttribute("data-testid")).toBe("cal-agenda-day-2026-07-18");
    expect(days[2].getAttribute("data-testid")).toBe("cal-agenda-day-2026-07-15");
  });

  it("同日内任务按时间倒序（最晚任务在前）", () => {
    // v2.6.13：使用本地时间字符串（不带 Z），避免 UTC 转换导致跨日
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", title: "A-8" }),
      makeTask({ id: "t2", due_date: "2026-07-15T12:00:00", title: "B-12" }),
      makeTask({ id: "t3", due_date: "2026-07-15T18:00:00", title: "C-18" }),
    ];
    render(<CalendarAgendaView tasks={tasks} projects={projects} />);
    const day = screen.getByTestId("cal-agenda-day-2026-07-15");
    const buttons = day.querySelectorAll('[data-testid^="cal-agenda-task-"]');
    // 倒序：C-18 在前
    expect(buttons[0].getAttribute("data-testid")).toBe("cal-agenda-task-t3");
    expect(buttons[1].getAttribute("data-testid")).toBe("cal-agenda-task-t2");
    expect(buttons[2].getAttribute("data-testid")).toBe("cal-agenda-task-t1");
  });

  it("右键任务：弹出 TaskContextMenu 含 5 项（编辑/复制/置顶/移动/删除）", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onPin = vi.fn();
    const onMove = vi.fn();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    render(
      <CalendarAgendaView
        tasks={[t]}
        projects={projects}
        onEdit={onEdit}
        onDelete={onDelete}
        onPin={onPin}
        onMove={onMove}
      />
    );
    // 右键点击任务按钮
    const btn = screen.getByTestId("cal-agenda-task-t1");
    fireEvent.contextMenu(btn, { clientX: 100, clientY: 200 });
    // 弹出菜单
    const menu = await screen.findByTestId("task-context-menu");
    expect(menu).toBeInTheDocument();
    expect(within(menu).getByText("编辑")).toBeInTheDocument();
    expect(within(menu).getByText("复制")).toBeInTheDocument();
    expect(within(menu).getByText("置顶")).toBeInTheDocument();
    expect(within(menu).getByText("移动")).toBeInTheDocument();
    expect(within(menu).getByText("删除")).toBeInTheDocument();
  });

  it("右键菜单 - 点击'编辑'触发 onEdit", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    render(
      <CalendarAgendaView
        tasks={[t]}
        projects={projects}
        onEdit={onEdit}
      />
    );
    fireEvent.contextMenu(screen.getByTestId("cal-agenda-task-t1"), { clientX: 100, clientY: 200 });
    const menu = await screen.findByTestId("task-context-menu");
    await user.click(within(menu).getByText("编辑"));
    expect(onEdit).toHaveBeenCalledWith("t1");
  });

  it("右键菜单 - 点击'删除'触发 onDelete", async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    render(
      <CalendarAgendaView
        tasks={[t]}
        projects={projects}
        onDelete={onDelete}
      />
    );
    fireEvent.contextMenu(screen.getByTestId("cal-agenda-task-t1"), { clientX: 100, clientY: 200 });
    const menu = await screen.findByTestId("task-context-menu");
    await user.click(within(menu).getByText("删除"));
    expect(onDelete).toHaveBeenCalledWith("t1");
  });
});
