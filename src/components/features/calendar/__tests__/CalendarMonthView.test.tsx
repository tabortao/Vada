/**
 * CalendarMonthView 组件测试（v2.6.12 / T-1061 / v2.6.13 增强 / v2.6.14 增强）
 *
 * 覆盖：
 * - 渲染 7 天列头（一-日）
 * - 渲染 42 格月历
 * - 任务按 due_date 分发
 * - 同一日期 >3 任务显示 +N
 * - 任务点击触发 onOpenDetail（fallback onEdit）
 * - 任务标题含时间前缀（如有 due_date 含 T）
 * - 已完成任务 line-through
 * - 点击日期触发 onDayClick
 * - 周末（周六/日）日期显示蓝色
 * - v2.6.14：整格可点击创建任务 + 任务按钮 stopPropagation 不触发 onDayClick
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarMonthView } from "../CalendarMonthView";
import { dateKey } from "@/lib/calendarGrid";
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
    due_date: "2026-07-15T00:00:00.000Z",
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

describe("CalendarMonthView (v2.6.12)", () => {
  it("渲染 7 天列头", () => {
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[]} />);
    for (const w of ["一", "二", "三", "四", "五", "六", "日"]) {
      expect(screen.getByText(w, { exact: false })).toBeInTheDocument();
    }
  });

  it("渲染 42 格（6×7）", () => {
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[]} />);
    const cells = screen.getAllByTestId(/^cal-month-day-2026-/);
    expect(cells).toHaveLength(42);
  });

  it("任务按 due_date 落在对应日期格", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T00:00:00.000Z", title: "中期评审" }),
      makeTask({ id: "t2", due_date: "2026-07-15T12:00:00.000Z", title: "终稿" }),
      makeTask({ id: "t3", due_date: "2026-07-20T00:00:00.000Z", title: "月报" }),
    ];
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={tasks} projects={projects} />);
    const day15 = screen.getByTestId("cal-month-day-2026-07-15");
    expect(within(day15).getByText("中期评审")).toBeInTheDocument();
    expect(within(day15).getByText("终稿")).toBeInTheDocument();
    const day20 = screen.getByTestId("cal-month-day-2026-07-20");
    expect(within(day20).getByText("月报")).toBeInTheDocument();
  });

  it("同一日期任务 >3 时显示 '+N'", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T00:00:00.000Z", title: "A" }),
      makeTask({ id: "t2", due_date: "2026-07-15T00:00:00.000Z", title: "B" }),
      makeTask({ id: "t3", due_date: "2026-07-15T00:00:00.000Z", title: "C" }),
      makeTask({ id: "t4", due_date: "2026-07-15T00:00:00.000Z", title: "D" }),
      makeTask({ id: "t5", due_date: "2026-07-15T00:00:00.000Z", title: "E" }),
    ];
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={tasks} projects={projects} />);
    const day15 = screen.getByTestId("cal-month-day-2026-07-15");
    expect(within(day15).getByText("+2")).toBeInTheDocument();
  });

  it("点击任务优先触发 onOpenDetail（fallback onEdit）", async () => {
    const onEdit = vi.fn();
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    const tasks = [makeTask({ id: "t1", due_date: "2026-07-15T00:00:00.000Z" })];
    render(
      <CalendarMonthView
        cursor={new Date(2026, 6, 1)}
        tasks={tasks}
        projects={projects}
        onEdit={onEdit}
        onOpenDetail={onOpenDetail}
      />
    );
    await user.click(screen.getByTestId("cal-month-task-t1"));
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("没有 onOpenDetail 时回退到 onEdit", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    const tasks = [makeTask({ id: "t1", due_date: "2026-07-15T00:00:00.000Z" })];
    render(
      <CalendarMonthView
        cursor={new Date(2026, 6, 1)}
        tasks={tasks}
        projects={projects}
        onEdit={onEdit}
      />
    );
    await user.click(screen.getByTestId("cal-month-task-t1"));
    expect(onEdit).toHaveBeenCalledWith("t1");
  });

  it("已完成任务标题 line-through", () => {
    const tasks = [makeTask({ id: "t1", due_date: "2026-07-15T00:00:00.000Z", title: "Done", status: "done" })];
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={tasks} projects={projects} />);
    const btn = screen.getByTestId("cal-month-task-t1");
    expect(btn.className).toMatch(/line-through/);
  });

  it("点击日期触发 onDayClick 并传入该 Date", async () => {
    const onDayClick = vi.fn();
    const user = userEvent.setup();
    render(
      <CalendarMonthView
        cursor={new Date(2026, 6, 1)}
        tasks={[]}
        onDayClick={onDayClick}
      />
    );
    const label = screen.getByTestId("cal-month-day-label-2026-07-15");
    await user.click(label);
    expect(onDayClick).toHaveBeenCalledTimes(1);
    const arg = onDayClick.mock.calls[0][0] as Date;
    expect(arg.getDate()).toBe(15);
  });

  it("周末日期显示蓝色文字", () => {
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[]} />);
    // 2026-07-04 是周六
    const sat = screen.getByTestId("cal-month-day-label-2026-07-04");
    expect(sat.className).toMatch(/text-blue/);
  });

  it("无 due_date 任务不显示在月历上", () => {
    const t = makeTask({ id: "t1", due_date: null, created_at: null as unknown as string });
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[t]} projects={projects} />);
    expect(screen.queryByTestId("cal-month-task-t1")).not.toBeInTheDocument();
  });

  it("任务标题包含时间前缀（v2.6.12 新增：如有时间）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", title: "晨跑" });
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[t]} projects={projects} />);
    const btn = screen.getByTestId("cal-month-task-t1");
    // 文本里应含 HH:mm
    expect(btn.textContent).toMatch(/\d{2}:\d{2}\s*晨跑/);
  });

  it("任务块含项目色背景 + 左侧色条（v2.6.12 滴答清单风格）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", project_id: "p1" });
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[t]} projects={projects} />);
    const btn = screen.getByTestId("cal-month-task-t1");
    // 项目色 #5B5BD6 淡化 10% = #5B5BD61A → jsdom 解析为 rgba(91, 91, 214, 0.1)
    expect(btn.style.backgroundColor).toBe("rgba(91, 91, 214, 0.1)");
    expect(btn.style.borderLeft).toContain("2px solid");
    expect(btn.style.borderLeft).toContain("rgb(91, 91, 214)");
  });

  it("无项目任务块用中性背景 + 无色条（v2.6.12 兜底）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", project_id: null });
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[t]} projects={projects} />);
    const btn = screen.getByTestId("cal-month-task-t1");
    // 无 project_id 时不设置 borderLeft（避免假色条）
    expect(btn.style.borderLeft).toBe("");
  });
});

describe("CalendarMonthView (v2.30.9 今天标记)", () => {
  /** 当前本地日期的 YYYY-MM-DD */
  function todayKey(): string {
    return dateKey(new Date());
  }

  it("今天的日期数字有实心主色圆点（反色文字）", () => {
    render(<CalendarMonthView cursor={new Date()} tasks={[]} />);
    const badge = screen.getByTestId(`cal-month-today-badge-${todayKey()}`);
    expect(badge.className).toMatch(/bg-primary/);
    expect(badge.className).toMatch(/text-primary-foreground/);
    expect(badge.className).toMatch(/rounded-full/);
  });

  it("非今天日期不渲染今天圆点", () => {
    const now = new Date();
    const other = new Date(now.getFullYear(), now.getMonth(), now.getDate() === 1 ? 2 : 1);
    render(<CalendarMonthView cursor={now} tasks={[]} />);
    expect(
      screen.queryByTestId(`cal-month-today-badge-${dateKey(other)}`)
    ).not.toBeInTheDocument();
  });

  it("今天整格有极淡主色底（与其他日期可区分）", () => {
    render(<CalendarMonthView cursor={new Date()} tasks={[]} />);
    const cell = screen.getByTestId(`cal-month-day-${todayKey()}`);
    expect(cell.className).toMatch(/bg-primary\/\[0\.04\]/);
  });
});

describe("CalendarMonthView (v2.6.14 增强)", () => {
  it("v2.6.14：点击日期数字触发 onDayClick（冒泡到父格）", async () => {
    const onDayClick = vi.fn();
    const user = userEvent.setup();
    render(
      <CalendarMonthView
        cursor={new Date(2026, 6, 1)}
        tasks={[]}
        onDayClick={onDayClick}
      />
    );
    // 点日期数字 span → 冒泡到父格 onClick → 触发 onDayClick
    const label = screen.getByTestId("cal-month-day-label-2026-07-15");
    await user.click(label);
    expect(onDayClick).toHaveBeenCalledTimes(1);
  });

  it("v2.6.14：点击整格空白区域也触发 onDayClick（不只日期数字）", async () => {
    const onDayClick = vi.fn();
    const user = userEvent.setup();
    render(
      <CalendarMonthView
        cursor={new Date(2026, 6, 1)}
        tasks={[]}
        onDayClick={onDayClick}
      />
    );
    // 直接点格子（不是日期数字 span）
    const cell = screen.getByTestId("cal-month-day-2026-07-15");
    await user.click(cell);
    expect(onDayClick).toHaveBeenCalledTimes(1);
    const arg = onDayClick.mock.calls[0][0] as Date;
    expect(arg.getDate()).toBe(15);
  });

  it("v2.6.14：点击任务块不会触发 onDayClick（stopPropagation 隔离）", async () => {
    const onDayClick = vi.fn();
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
    render(
      <CalendarMonthView
        cursor={new Date(2026, 6, 1)}
        tasks={[t]}
        projects={projects}
        onDayClick={onDayClick}
        onOpenDetail={onOpenDetail}
      />
    );
    await user.click(screen.getByTestId("cal-month-task-t1"));
    // 任务块触发 onOpenDetail
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
    // 但不应触发 onDayClick
    expect(onDayClick).not.toHaveBeenCalled();
  });

  it("v2.6.14：非本月格（inMonth=false）不响应点击", async () => {
    const onDayClick = vi.fn();
    const user = userEvent.setup();
    render(
      <CalendarMonthView
        cursor={new Date(2026, 6, 1)}
        tasks={[]}
        onDayClick={onDayClick}
      />
    );
    // 2026-07-01 是周三，本月第一天之前的 6/29、6/30 是 6 月的填充格（inMonth=false）
    // 它们在 7 月视图里也显示，但点击不应触发 onDayClick
    const june29 = screen.getByTestId("cal-month-day-2026-06-29");
    await user.click(june29);
    expect(onDayClick).not.toHaveBeenCalled();
  });

  it("v2.6.14：不传 onDayClick 时点击格不报错", async () => {
    const user = userEvent.setup();
    render(
      <CalendarMonthView
        cursor={new Date(2026, 6, 1)}
        tasks={[]}
      />
    );
    const cell = screen.getByTestId("cal-month-day-2026-07-15");
    await expect(user.click(cell)).resolves.not.toThrow();
  });
});

describe("CalendarMonthView (v2.32.2 隐藏周末)", () => {
  it("hideWeekends=true → 只渲染周一至周五列头", () => {
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[]} hideWeekends />);
    for (const w of ["一", "二", "三", "四", "五"]) {
      expect(screen.getByText(w, { exact: false })).toBeInTheDocument();
    }
    // 周六 / 周日列头不渲染
    expect(screen.queryByText("六", { exact: false })).not.toBeInTheDocument();
    expect(screen.queryByText("日", { exact: false })).not.toBeInTheDocument();
  });

  it("hideWeekends=true → 6×5 = 30 格（不含周六周日）", () => {
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[]} hideWeekends />);
    const cells = screen.getAllByTestId(/^cal-month-day-2026-/);
    expect(cells).toHaveLength(30);
    // 2026-07-04 是周六，不应渲染
    expect(screen.queryByTestId("cal-month-day-2026-07-04")).not.toBeInTheDocument();
    // 2026-07-05 是周日，不应渲染
    expect(screen.queryByTestId("cal-month-day-2026-07-05")).not.toBeInTheDocument();
  });

  it("hideWeekends=false（默认）→ 仍渲染 42 格", () => {
    render(<CalendarMonthView cursor={new Date(2026, 6, 1)} tasks={[]} />);
    expect(screen.getAllByTestId(/^cal-month-day-2026-/)).toHaveLength(42);
  });
});
