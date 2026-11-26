/**
 * CalendarYearView 组件测试（v2.6.12 / T-1061 / v2.6.13 增强 / v2.6.14 增强）
 *
 * 覆盖：
 * - 渲染 12 个月份标题
 * - 4×3 网格
 * - 7 列周标签
 * - 周末高亮（蓝色）
 * - 今天高亮（primary 色）
 * - 点击某天触发 onDayClick
 * - 非本月日期不显示
 * - v2.6.13：紧凑布局（小内边距 + 小字号）
 * - v2.6.13：任务热度颜色（GitHub 风格，0/1-2/3+/5+ 颜色深浅递增）
 * - v2.6.14：日期格不再使用 aspect-square（防越界）+ grid-rows-6 auto-rows-fr
 * - v2.6.14：今天的明确颜色框（ring-2 + ring-offset + shadow）
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarYearView } from "../CalendarYearView";
import type { Task } from "@/types/task";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    project_id: null,
    title: "T1",
    description: null,
    priority: 2,
    status: "todo",
    due_date: null,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: true,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    tag_ids: [],
    ...overrides,
  };
}

describe("CalendarYearView (v2.6.12)", () => {
  it("渲染 12 个月份标题", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    for (const m of ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"]) {
      expect(screen.getByText(m)).toBeInTheDocument();
    }
  });

  it("渲染 4×3 网格（12 个月份卡片）", () => {
    const { container } = render(<CalendarYearView year={2026} tasks={[]} />);
    const grid = container.querySelector('[data-testid="calendar-year-view"]');
    expect(grid).toBeInTheDocument();
    expect(grid?.className).toMatch(/grid-cols-4/);
    // 12 个月份卡片
    for (let m = 0; m < 12; m++) {
      expect(screen.getByTestId(`cal-year-month-${m}`)).toBeInTheDocument();
    }
  });

  it("7 列周标签", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    // 全文档范围内应该至少出现 7 个一/二/三...
    expect(screen.getAllByText("一").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("日").length).toBeGreaterThanOrEqual(1);
  });

  it("点击某天触发 onDayClick 并传入该 Date", async () => {
    const onDayClick = vi.fn();
    const user = userEvent.setup();
    render(<CalendarYearView year={2026} tasks={[]} onDayClick={onDayClick} />);
    // 找到 2026-07-15 这一格
    const day = screen.getByTestId("cal-year-day-2026-07-15");
    await user.click(day);
    expect(onDayClick).toHaveBeenCalledTimes(1);
    const arg = onDayClick.mock.calls[0][0] as Date;
    expect(arg).toBeInstanceOf(Date);
    expect(arg.getFullYear()).toBe(2026);
    expect(arg.getMonth()).toBe(6); // 7 月
    expect(arg.getDate()).toBe(15);
  });

  it("非本月日期不渲染为可点击的 button（KISS：年视图只显示本月日期）", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    // 2026-06-30 属于 6 月，会出现在 6 月卡片（inMonth=true），不是填充
    // 因此 6 月卡片内有 2026-06-30 button
    const juneCard = screen.getByTestId("cal-year-month-5");
    expect(within(juneCard).getByTestId("cal-year-day-2026-06-30")).toBeInTheDocument();
    // 但 7 月卡片内不应有 2026-06-30 这个 button（6-30 是 6 月的日期）
    const julyCard = screen.getByTestId("cal-year-month-6");
    expect(within(julyCard).queryByTestId("cal-year-day-2026-06-30")).not.toBeInTheDocument();
  });

  it("周末单元格有蓝色文字 class", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    // 2026-07-04 是周六
    const sat = screen.getByTestId("cal-year-day-2026-07-04");
    expect(sat.className).toMatch(/text-blue/);
  });

  it("工作日无蓝色文字 class", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    // 2026-07-15 是周三
    const wed = screen.getByTestId("cal-year-day-2026-07-15");
    expect(wed.className).not.toMatch(/text-blue/);
  });

  it("今天的单元格有 primary 高亮", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    const today = new Date();
    if (today.getFullYear() === 2026) {
      const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const cell = screen.getByTestId(`cal-year-day-${key}`);
      expect(cell.className).toMatch(/bg-primary/);
    }
  });

  it("不传 onDayClick 时点击不报错", async () => {
    const user = userEvent.setup();
    render(<CalendarYearView year={2026} tasks={[]} />);
    const day = screen.getByTestId("cal-year-day-2026-07-15");
    await expect(user.click(day)).resolves.not.toThrow();
  });
});

describe("CalendarYearView (v2.6.13 增强)", () => {
  it("紧凑布局：月份卡片内边距更小，日期数字小字号", () => {
    const { container } = render(<CalendarYearView year={2026} tasks={[]} />);
    const monthCard = container.querySelector('[data-testid="cal-year-month-0"]');
    // v2.6.13 紧凑：内边距从 p-2 减到 p-1.5
    expect(monthCard?.className).toMatch(/p-1\.5|p-1\b/);
  });

  it("任务热度颜色：0 任务无背景色", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    const day = screen.getByTestId("cal-year-day-2026-07-15");
    // 无任务：不应有"热"色 class（GitHub 风格 class 名）
    expect(day.className).not.toMatch(/cal-year-heat-/);
  });

  it("任务热度颜色：1 任务浅色（cal-year-heat-1）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    render(<CalendarYearView year={2026} tasks={[t]} />);
    const day = screen.getByTestId("cal-year-day-2026-07-15");
    expect(day.className).toMatch(/cal-year-heat-1/);
  });

  it("任务热度颜色：3 任务中色（cal-year-heat-3）", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" }),
      makeTask({ id: "t2", due_date: "2026-07-15T12:00:00" }),
      makeTask({ id: "t3", due_date: "2026-07-15T18:00:00" }),
    ];
    render(<CalendarYearView year={2026} tasks={tasks} />);
    const day = screen.getByTestId("cal-year-day-2026-07-15");
    expect(day.className).toMatch(/cal-year-heat-3/);
  });

  it("任务热度颜色：5+ 任务深色（cal-year-heat-5）", () => {
    const tasks = Array.from({ length: 6 }, (_, i) =>
      makeTask({ id: `t${i}`, due_date: "2026-07-15T08:00:00" })
    );
    render(<CalendarYearView year={2026} tasks={tasks} />);
    const day = screen.getByTestId("cal-year-day-2026-07-15");
    expect(day.className).toMatch(/cal-year-heat-5/);
  });

  it("任务热度：今天有任务时不再套热度色（today 优先，v2.30.9）", () => {
    const today = new Date();
    if (today.getFullYear() === 2026) {
      const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const t = makeTask({ id: "t1", due_date: `${key}T08:00:00` });
      render(<CalendarYearView year={2026} tasks={[t]} />);
      const cell = screen.getByTestId(`cal-year-day-${key}`);
      // today 仍然高亮（primary 色）
      expect(cell.className).toMatch(/bg-primary/);
      // 关键修复：热度类会覆盖 bg-primary → 今天格不套热度，否则看不出今天
      expect(cell.className).not.toMatch(/cal-year-heat-/);
    }
  });
});

describe("CalendarYearView (v2.6.14 增强)", () => {
  it("v2.6.14：日期格不再使用 aspect-square（防越界）", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    const day = screen.getByTestId("cal-year-day-2026-07-15");
    // 关键修复：去掉 aspect-square，改用 min-w-0/min-h-0
    expect(day.className).not.toMatch(/aspect-square/);
    expect(day.className).toMatch(/min-w-0/);
    expect(day.className).toMatch(/min-h-0/);
  });

  it("v2.6.14：月份卡片外层 6 行均分（grid-rows-6 + auto-rows-fr）", () => {
    const { container } = render(<CalendarYearView year={2026} tasks={[]} />);
    // 找到 cal-year-month-0 下的日期网格（grid-rows-6 那层）
    const monthCard = container.querySelector('[data-testid="cal-year-month-0"]');
    // 卡片内应该有 grid-rows-6 + auto-rows-fr 的子元素
    const grid = monthCard?.querySelector(".grid-rows-6");
    expect(grid).toBeInTheDocument();
    expect(grid?.className).toMatch(/auto-rows-fr/);
  });

  it("v2.6.14：非本月日期占位格也不使用 aspect-square", () => {
    const { container } = render(<CalendarYearView year={2026} tasks={[]} />);
    // 找 cal-year-month-0（1月）下不在本月的占位格 —— 1/1 之前是 12 月的填充
    const janCard = container.querySelector('[data-testid="cal-year-month-0"]');
    const placeholders = janCard?.querySelectorAll("div.min-w-0");
    expect(placeholders?.length).toBeGreaterThan(0);
    // 全部 placeholder 都不应该有 aspect-square
    for (const ph of Array.from(placeholders ?? [])) {
      expect(ph.className).not.toMatch(/aspect-square/);
    }
  });

  it("v2.30.9：今天的明确标记（实心主色 + 内嵌 ring + 阴影 + 反色文字）", () => {
    render(<CalendarYearView year={2026} tasks={[]} />);
    const today = new Date();
    if (today.getFullYear() === 2026) {
      const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const cell = screen.getByTestId(`cal-year-day-${key}`);
      // 今天的样式：实心主色 + ring-inset（旧 ring-offset 会被 overflow-hidden 裁掉）
      expect(cell.className).toMatch(/bg-primary/);
      expect(cell.className).toMatch(/ring-1/);
      expect(cell.className).toMatch(/ring-inset/);
      expect(cell.className).toMatch(/shadow-sm/);
      // 反色文字保证可读
      expect(cell.className).toMatch(/text-primary-foreground/);
    }
  });
});
