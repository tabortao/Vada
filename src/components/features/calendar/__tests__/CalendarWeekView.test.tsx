/**
 * CalendarWeekView 组件测试（v2.6.12 / T-1061 / v2.6.13 增强 / v2.6.15 重构）
 *
 * 覆盖：
 * - 渲染 7 个日期列头（周一-周日）
 * - 渲染 15 段时间轴（v2.6.15 新设计）
 * - 有时间的任务按时段定位
 * - 无时间的任务在顶部"全天"区域
 * - 任务点击触发 onOpenDetail
 * - 跨月/跨年周正确处理
 * - 任务块显示"HH:mm - HH:mm"时间段格式（滴答清单风格）
 * - v2.6.15：项目色背景 + 左侧色条
 * - v2.6.15：hhmmToSlot 工具函数测试
 * - v2.6.15：toLocalDateTimeInputValue 工具函数测试
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarWeekView } from "../CalendarWeekView";
import {
  WEEK_TIME_SLOTS,
  dateKey,
  hhmmToSlot,
  hourToSlotIndex,
  toLocalDateTimeInputValue,
  type WeekTimeSlot,
} from "@/lib/calendarGrid";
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
  { id: "p2", name: "P2", code: null, type: "other", phase: "doing", client: null, start_date: null, end_date: null, status: "active", archived_at: null, notes: null, folder_path: "D:/y", color: "#F59E0B", created_at: "", updated_at: "" },
];

describe("CalendarWeekView (v2.6.12 基础)", () => {
  it("渲染 7 个日期列头（周一-周日）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    for (const d of ["13", "14", "15", "16", "17", "18", "19"]) {
      // 7 月 13-19 日是 2026 年第 29 周
      expect(screen.getByTestId(`cal-week-header-2026-07-${d}`)).toBeInTheDocument();
    }
  });

  it("有时间的任务按时段定位", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", title: "晨跑" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const col = screen.getByTestId("cal-week-col-2026-07-15");
    expect(within(col).getByTestId("cal-week-task-t1")).toBeInTheDocument();
    const block = within(col).getByTestId("cal-week-task-t1");
    expect(block.textContent).toContain("晨跑");
  });

  it("无时间的任务在顶部'全天'区域", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15", title: "全天任务" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const col = screen.getByTestId("cal-week-col-2026-07-15");
    expect(within(col).getByTestId("cal-week-allday-t1")).toBeInTheDocument();
    expect(within(col).queryByTestId("cal-week-task-t1")).not.toBeInTheDocument();
  });

  it("点击任务触发 onOpenDetail", async () => {
    const onOpenDetail = vi.fn();
    const onEdit = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[t]}
        projects={projects}
        onEdit={onEdit}
        onOpenDetail={onOpenDetail}
      />
    );
    await user.click(screen.getByTestId("cal-week-task-t1"));
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("没有 onOpenDetail 时回退到 onEdit", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[t]}
        projects={projects}
        onEdit={onEdit}
      />
    );
    await user.click(screen.getByTestId("cal-week-task-t1"));
    expect(onEdit).toHaveBeenCalledWith("t1");
  });

  it("跨月周正确处理（2026-08-31 周一 → 9-6）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 7, 31)} tasks={[]} />);
    expect(screen.getByTestId("cal-week-header-2026-08-31")).toBeInTheDocument();
    expect(screen.getByTestId("cal-week-header-2026-09-06")).toBeInTheDocument();
  });

  it("已完成任务 line-through", () => {
    const t = makeTask({
      id: "t1",
      due_date: "2026-07-15T08:00:00",
      title: "Done",
      status: "done",
    });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    expect(block.className).toMatch(/line-through/);
  });

  it("周日回到本周一（cursor=周日）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 19)} tasks={[]} />);
    expect(screen.getByTestId("cal-week-header-2026-07-13")).toBeInTheDocument();
    expect(screen.getByTestId("cal-week-header-2026-07-19")).toBeInTheDocument();
  });
});

describe("CalendarWeekView (v2.6.15 重构：15 段时间轴)", () => {
  it("渲染 15 段时间轴（合并 00-07、21-00 各 1 行，正午单独 1 行）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    // 15 段标签
    expect(screen.getByText("00:00-07:00")).toBeInTheDocument();
    expect(screen.getByText("08:00")).toBeInTheDocument();
    expect(screen.getByText("09:00")).toBeInTheDocument();
    expect(screen.getByText("10:00")).toBeInTheDocument();
    expect(screen.getByText("11:00")).toBeInTheDocument();
    expect(screen.getByText("正午")).toBeInTheDocument();
    expect(screen.getByText("13:00")).toBeInTheDocument();
    expect(screen.getByText("14:00")).toBeInTheDocument();
    expect(screen.getByText("15:00")).toBeInTheDocument();
    expect(screen.getByText("16:00")).toBeInTheDocument();
    expect(screen.getByText("17:00")).toBeInTheDocument();
    expect(screen.getByText("18:00")).toBeInTheDocument();
    expect(screen.getByText("19:00")).toBeInTheDocument();
    expect(screen.getByText("20:00")).toBeInTheDocument();
    expect(screen.getByText("21:00-00:00")).toBeInTheDocument();
    // v2.6.13 之前的 24 行小时标签（00:00 到 23:00）已不再渲染
    expect(screen.queryByText("23:00")).not.toBeInTheDocument();
  });

  it("每列渲染 15 个时段槽（cal-week-slot-{colKey}-{idx}）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    const col = screen.getByTestId("cal-week-col-2026-07-15");
    for (let i = 0; i < 15; i++) {
      expect(within(col).getByTestId(`cal-week-slot-2026-07-15-${i}`)).toBeInTheDocument();
    }
  });

  it("顶部表头显示周数（如 2026-07-15 是 29 周）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    // 2026-07-15 是周三，第 29 周
    expect(screen.getByText("29周")).toBeInTheDocument();
  });

  it("v2.6.18：任务块不再显示时间范围（移除 '8:30 - 9:30' 节省空间）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", title: "晨跑" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 不再显示 "08:00 - 09:00" 这种时间段
    expect(block.textContent).not.toContain("08:00 - 09:00");
    // title 提示也只显示开始时间 + 标题
    expect(block.getAttribute("title")).toBe("08:00 · 晨跑");
    // 块内文本只有标题
    expect(block.textContent).toContain("晨跑");
  });

  it("任务块含项目色背景（10% 透明）+ 左侧 3px 色条", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", project_id: "p1" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 1A hex = 10% 透明 (rgba 0.1)
    expect(block.style.backgroundColor).toBe("rgba(91, 91, 214, 0.1)");
    expect(block.style.borderLeft).toContain("3px solid rgb(91, 91, 214)");
  });

  it("不同项目有不同背景色（v2.6.15 用户需求）", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", project_id: "p1" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T09:00:00", project_id: "p2" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[t1, t2]}
        projects={projects}
      />
    );
    const b1 = screen.getByTestId("cal-week-task-t1");
    const b2 = screen.getByTestId("cal-week-task-t2");
    // p1 是 #5B5BD6 紫色，p2 是 #F59E0B 橙色
    expect(b1.style.backgroundColor).toBe("rgba(91, 91, 214, 0.1)");
    expect(b2.style.backgroundColor).toBe("rgba(245, 158, 11, 0.1)");
    expect(b1.style.backgroundColor).not.toBe(b2.style.backgroundColor);
  });

  it("任务块按周一到周日排布（created_at/due_date 落入哪列显示在哪列）", () => {
    // 周一任务 + 周三任务 + 周日任务
    const tMon = makeTask({ id: "t-mon", due_date: "2026-07-13T08:00:00", title: "周一" });
    const tWed = makeTask({ id: "t-wed", due_date: "2026-07-15T08:00:00", title: "周三" });
    const tSun = makeTask({ id: "t-sun", due_date: "2026-07-19T08:00:00", title: "周日" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[tMon, tWed, tSun]}
        projects={projects}
      />
    );
    // 周一在 7-13 列
    const colMon = screen.getByTestId("cal-week-col-2026-07-13");
    expect(within(colMon).getByTestId("cal-week-task-t-mon")).toBeInTheDocument();
    // 周三在 7-15 列
    const colWed = screen.getByTestId("cal-week-col-2026-07-15");
    expect(within(colWed).getByTestId("cal-week-task-t-wed")).toBeInTheDocument();
    // 周日在 7-19 列
    const colSun = screen.getByTestId("cal-week-col-2026-07-19");
    expect(within(colSun).getByTestId("cal-week-task-t-sun")).toBeInTheDocument();
  });

  it("v2.6.18：单任务 → 任务块高度 = SLOT_HEIGHT / 3 - 2 ≈ 16.67px（垂直堆叠的 1 行高）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // v2.6.18：行高 = 56 / 3 - 2 = 16.666...px（用 toBeCloseTo 避免浮点精度问题）
    const heightPx = parseFloat(block.style.height);
    expect(heightPx).toBeCloseTo(16.666, 2);
  });

  it("v2.6.15：任务块 top 按 hhmmToSlot 计算（8:00 → 第 1 个 slot 顶部）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 8:00 → slotIdx 1, minuteOffset 0 → top = 1 * 56 = 56
    expect(block.style.top).toBe("56px");
  });

  it("v2.6.15：任务块带项目色顶部色块（参考滴答清单'▍' 视觉）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", project_id: "p1" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 顶部色块（v2.6.18: 高度从 h-1 缩窄到 h-0.5，但仍是 div 包 w-3）
    const colorBar = block.querySelector("div.w-3");
    expect(colorBar).toBeInTheDocument();
    expect((colorBar as HTMLElement).style.backgroundColor).toBe("rgb(91, 91, 214)");
  });
});

describe("CalendarWeekView (v2.6.18 重构：行优先布局 + +N)", () => {
  it("v2.6.18：单任务 → rowInSlot=0, totalRows=3, hiddenCount=0（单任务占 1 行）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // v2.6.18：data 属性改为行优先
    expect(block.getAttribute("data-row-in-slot")).toBe("0");
    expect(block.getAttribute("data-total-rows")).toBe("3");
    expect(block.getAttribute("data-hidden-count")).toBe("0");
    // 单任务：仍用 left-0.5 right-0.5（视觉与 v2.6.17 一致）
    expect(block.className).toMatch(/left-0\.5/);
    expect(block.className).toMatch(/right-0\.5/);
  });

  it("v2.6.18：同 slot 2 任务 → 垂直堆叠 2 行（rowInSlot=0/1, totalRows=3）", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T08:00:00" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[t1, t2]}
        projects={projects}
      />
    );
    const b1 = screen.getByTestId("cal-week-task-t1");
    const b2 = screen.getByTestId("cal-week-task-t2");
    // 2 任务都在 totalRows=3 的布局中（还有 1 个空行）
    expect(b1.getAttribute("data-row-in-slot")).toBe("0");
    expect(b1.getAttribute("data-total-rows")).toBe("3");
    expect(b1.getAttribute("data-hidden-count")).toBe("0");
    expect(b2.getAttribute("data-row-in-slot")).toBe("1");
    expect(b2.getAttribute("data-total-rows")).toBe("3");
    // 垂直堆叠：top 不同（同 slot，不同 rowInSlot）
    const t1Top = parseFloat(b1.style.top);
    const t2Top = parseFloat(b2.style.top);
    expect(t2Top).toBeGreaterThan(t1Top);
    // 高度相同（同 rowHeight）
    expect(b1.style.height).toBe(b2.style.height);
  });

  it("v2.6.18：同 slot 3 任务 → 垂直堆叠 3 行（rowInSlot=0/1/2, totalRows=3）", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T14:00:00" }),
      makeTask({ id: "t2", due_date: "2026-07-15T14:00:00" }),
      makeTask({ id: "t3", due_date: "2026-07-15T14:00:00" }),
    ];
    render(
      <CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={tasks} projects={projects} />
    );
    const b1 = screen.getByTestId("cal-week-task-t1");
    const b2 = screen.getByTestId("cal-week-task-t2");
    const b3 = screen.getByTestId("cal-week-task-t3");
    expect(b1.getAttribute("data-row-in-slot")).toBe("0");
    expect(b2.getAttribute("data-row-in-slot")).toBe("1");
    expect(b3.getAttribute("data-row-in-slot")).toBe("2");
    expect(b1.getAttribute("data-total-rows")).toBe("3");
    expect(b2.getAttribute("data-total-rows")).toBe("3");
    expect(b3.getAttribute("data-total-rows")).toBe("3");
    expect(b1.getAttribute("data-hidden-count")).toBe("0");
  });

  it("v2.6.18：同 slot 4 任务 → 显示 3 行 + '+1' 提示（hiddenCount=1, totalRows=4）", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T14:00:00" }),
      makeTask({ id: "t2", due_date: "2026-07-15T14:00:00" }),
      makeTask({ id: "t3", due_date: "2026-07-15T14:00:00" }),
      makeTask({ id: "t4", due_date: "2026-07-15T14:00:00" }),
    ];
    render(
      <CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={tasks} projects={projects} />
    );
    // 4 个任务都在 visible 列表中（hiddenCount=1 不会让前 3 个消失）
    const b1 = screen.getByTestId("cal-week-task-t1");
    const b2 = screen.getByTestId("cal-week-task-t2");
    const b3 = screen.getByTestId("cal-week-task-t3");
    expect(b1.getAttribute("data-row-in-slot")).toBe("0");
    expect(b2.getAttribute("data-row-in-slot")).toBe("1");
    expect(b3.getAttribute("data-row-in-slot")).toBe("2");
    expect(b1.getAttribute("data-total-rows")).toBe("4");
    expect(b2.getAttribute("data-total-rows")).toBe("4");
    expect(b3.getAttribute("data-total-rows")).toBe("4");
    expect(b1.getAttribute("data-hidden-count")).toBe("1");
    // +1 提示
    const more = screen.getByTestId("cal-week-more-2026-07-15-7");
    expect(more.textContent).toBe("+1");
  });

  it("v2.6.18：同 slot 7 任务 → 显示 3 行 + '+4' 提示（hiddenCount=4, totalRows=4）", () => {
    const tasks = Array.from({ length: 7 }, (_, i) =>
      makeTask({ id: `t${i + 1}`, due_date: "2026-07-15T14:00:00" })
    );
    render(
      <CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={tasks} projects={projects} />
    );
    // 7 个任务中只显示前 3 个
    expect(screen.queryByTestId("cal-week-task-t1")).toBeInTheDocument();
    expect(screen.queryByTestId("cal-week-task-t2")).toBeInTheDocument();
    expect(screen.queryByTestId("cal-week-task-t3")).toBeInTheDocument();
    expect(screen.queryByTestId("cal-week-task-t4")).not.toBeInTheDocument();
    // +4 提示
    const more = screen.getByTestId("cal-week-more-2026-07-15-7");
    expect(more.textContent).toBe("+4");
  });

  it("v2.6.18：不同 slot 任务分别布局，互不影响", () => {
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T14:00:00" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[t1, t2]}
        projects={projects}
      />
    );
    const b1 = screen.getByTestId("cal-week-task-t1");
    const b2 = screen.getByTestId("cal-week-task-t2");
    // 不同 slot：rowInSlot=0, totalRows=3, hiddenCount=0
    expect(b1.getAttribute("data-row-in-slot")).toBe("0");
    expect(b1.getAttribute("data-total-rows")).toBe("3");
    expect(b1.getAttribute("data-hidden-count")).toBe("0");
    expect(b2.getAttribute("data-row-in-slot")).toBe("0");
    expect(b2.getAttribute("data-total-rows")).toBe("3");
    expect(b2.getAttribute("data-hidden-count")).toBe("0");
  });

  it("v2.6.18：同 slot 多任务的 z-10 仍在 slot 之上，不触发 onSlotClick", async () => {
    const onSlotClick = vi.fn();
    const user = userEvent.setup();
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T08:00:00" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[t1, t2]}
        projects={projects}
        onSlotClick={onSlotClick}
      />
    );
    await user.click(screen.getByTestId("cal-week-task-t1"));
    expect(onSlotClick).not.toHaveBeenCalled();
  });

  it("v2.6.18：同 slot 多任务，点击其中一个不影响另一个的渲染", async () => {
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    const t1 = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", title: "任务1" });
    const t2 = makeTask({ id: "t2", due_date: "2026-07-15T08:00:00", title: "任务2" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[t1, t2]}
        projects={projects}
        onOpenDetail={onOpenDetail}
      />
    );
    expect(screen.getByTestId("cal-week-task-t1")).toBeInTheDocument();
    expect(screen.getByTestId("cal-week-task-t2")).toBeInTheDocument();
    await user.click(screen.getByTestId("cal-week-task-t1"));
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
  });

  it("v2.6.18：收件箱任务（inbox=true, project_id=null）用 INBOX_COLOR（rgb）作为背景与色条", () => {
    const t = makeTask({
      id: "t1",
      due_date: "2026-07-15T08:00:00",
      project_id: null,
      inbox: true,
    });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 收件箱是 rgb 颜色，不再加 1A 透明度
    expect(block.style.backgroundColor).toBe("rgb(244, 238, 225)");
    expect(block.style.borderLeft).toContain("3px solid rgb(244, 238, 225)");
  });

  it("v2.6.18：项目色（hex）保持 v2.6.15 行为（加 1A 透明度）", () => {
    const t = makeTask({
      id: "t1",
      due_date: "2026-07-15T08:00:00",
      project_id: "p1",
    });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 项目色 hex 仍加 1A 透明度
    expect(block.style.backgroundColor).toBe("rgba(91, 91, 214, 0.1)");
    expect(block.style.borderLeft).toContain("3px solid rgb(91, 91, 214)");
  });
});

describe("CalendarWeekView (v2.6.16 增强：标签防换行 + 点击 slot 创建)", () => {
  it("v2.6.16：合并段时间轴标签（如 '00:00-07:00'）单行显示（whitespace-nowrap）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    const slot0 = screen.getByTestId("cal-week-timeslot-0");
    const label0 = slot0.querySelector("span");
    expect(label0).toBeInTheDocument();
    expect(label0).toHaveTextContent("00:00-07:00");
    // 关键：whitespace-nowrap 防折行
    expect(label0?.className).toMatch(/whitespace-nowrap/);

    const slot14 = screen.getByTestId("cal-week-timeslot-14");
    const label14 = slot14.querySelector("span");
    expect(label14).toHaveTextContent("21:00-00:00");
    expect(label14?.className).toMatch(/whitespace-nowrap/);
  });

  it("v2.6.16：周视图网格列宽 80px（v2.6.15 之前是 72px 不够装 '00:00-07:00'）", () => {
    const { container } = render(
      <CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />
    );
    // 顶部表头 grid + 主体 grid 都用 80px（Tailwind 任意值类原样保留在 className）
    // 至少存在 2 个含 grid-cols-[80px 的 div
    const html = container.innerHTML;
    const matches80 = (html.match(/grid-cols-\[80px/g) ?? []).length;
    expect(matches80).toBeGreaterThanOrEqual(2);
    // 验证 v2.6.15 的 72px 已不再出现
    expect(html).not.toMatch(/grid-cols-\[72px/);
  });

  it("v2.6.16：点击空白 slot 触发 onSlotClick 并传入 date + slot", async () => {
    const onSlotClick = vi.fn();
    const user = userEvent.setup();
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[]}
        onSlotClick={onSlotClick}
      />
    );
    // 点击周三 7-15 列的第 1 个 slot（08:00）
    const slot = screen.getByTestId("cal-week-slot-2026-07-15-1");
    await user.click(slot);
    expect(onSlotClick).toHaveBeenCalledTimes(1);
    const [date, slotInfo] = onSlotClick.mock.calls[0] as [Date, WeekTimeSlot];
    expect(date).toBeInstanceOf(Date);
    expect(date.getDate()).toBe(15);
    expect(date.getMonth()).toBe(6); // 7 月
    expect(slotInfo.startHour).toBe(8);
    expect(slotInfo.startMinute).toBe(0);
  });

  it("v2.6.16：点击合并段 slot（00:00-07:00）传入 startHour=0", async () => {
    const onSlotClick = vi.fn();
    const user = userEvent.setup();
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[]}
        onSlotClick={onSlotClick}
      />
    );
    const slot = screen.getByTestId("cal-week-slot-2026-07-15-0");
    await user.click(slot);
    const [, slotInfo] = onSlotClick.mock.calls[0] as [Date, WeekTimeSlot];
    expect(slotInfo.startHour).toBe(0);
    expect(slotInfo.label).toBe("00:00-07:00");
  });

  it("v2.6.16：不传 onSlotClick 时点击 slot 不报错且无 cursor-pointer", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    const slot = screen.getByTestId("cal-week-slot-2026-07-15-1");
    // 不传 onSlotClick 时不应有 cursor-pointer 类
    expect(slot.className).not.toMatch(/cursor-pointer/);
  });

  it("v2.6.16：传 onSlotClick 时 slot 元素含 cursor-pointer + transition-colors", () => {
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[]}
        onSlotClick={() => {}}
      />
    );
    const slot = screen.getByTestId("cal-week-slot-2026-07-15-1");
    expect(slot.className).toMatch(/cursor-pointer/);
    expect(slot.className).toMatch(/transition-colors/);
    expect(slot.className).toMatch(/hover:bg-secondary/);
  });

  it("v2.6.16：点击任务块不触发 onSlotClick（任务块 z-10 在 slot 上层）", async () => {
    const onSlotClick = vi.fn();
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    render(
      <CalendarWeekView
        cursor={new Date(2026, 6, 15)}
        tasks={[t]}
        projects={projects}
        onOpenDetail={onOpenDetail}
        onSlotClick={onSlotClick}
      />
    );
    // 点击任务块 → 触发 onOpenDetail
    await user.click(screen.getByTestId("cal-week-task-t1"));
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
    // 不应触发 onSlotClick
    expect(onSlotClick).not.toHaveBeenCalled();
  });
});

describe("CalendarWeekView (v2.30.9 今天标记)", () => {
  it("今天列头有「今天」标签 + 实心主色圆点", () => {
    const today = new Date();
    render(<CalendarWeekView cursor={today} tasks={[]} />);
    const key = dateKey(today);
    const header = screen.getByTestId(`cal-week-header-${key}`);
    expect(within(header).getByTestId(`cal-week-today-badge-${key}`)).toBeInTheDocument();
    expect(header.textContent).toContain("今天");
    // 列头淡主色底
    expect(header.className).toMatch(/bg-primary\/\[0\.06\]/);
  });

  it("今天整列有极淡主色底（与相邻列可区分）", () => {
    const today = new Date();
    render(<CalendarWeekView cursor={today} tasks={[]} />);
    const col = screen.getByTestId(`cal-week-col-${dateKey(today)}`);
    expect(col.className).toMatch(/bg-primary\/\[0\.03\]/);
    // 非今天列不带今天底色
    const other = new Date(today);
    // 取同周的另一天：今天是周一时取 +1（否则 -1 会落到上一周的周日）
    other.setDate(today.getDate() + (today.getDay() === 1 ? 1 : -1));
    const otherCol = screen.getByTestId(`cal-week-col-${dateKey(other)}`);
    expect(otherCol.className).not.toMatch(/bg-primary\/\[0\.03\]/);
  });
});

describe("CalendarWeekView (v2.32.2 隐藏周末)", () => {
  it("hideWeekends=true → 只渲染周一至周五 5 个列头", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} hideWeekends />);
    // 7/13-7/17 周一至周五
    for (const d of ["13", "14", "15", "16", "17"]) {
      expect(screen.getByTestId(`cal-week-header-2026-07-${d}`)).toBeInTheDocument();
    }
    // 7/18 周六、7/19 周日不渲染
    expect(screen.queryByTestId("cal-week-header-2026-07-18")).not.toBeInTheDocument();
    expect(screen.queryByTestId("cal-week-header-2026-07-19")).not.toBeInTheDocument();
  });

  it("hideWeekends=true → 列体也不渲染周六周日", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} hideWeekends />);
    for (const d of ["13", "14", "15", "16", "17"]) {
      expect(screen.getByTestId(`cal-week-col-2026-07-${d}`)).toBeInTheDocument();
    }
    expect(screen.queryByTestId("cal-week-col-2026-07-18")).not.toBeInTheDocument();
    expect(screen.queryByTestId("cal-week-col-2026-07-19")).not.toBeInTheDocument();
  });

  it("hideWeekends=false（默认）→ 仍渲染 7 列", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    for (const d of ["13", "14", "15", "16", "17", "18", "19"]) {
      expect(screen.getByTestId(`cal-week-col-2026-07-${d}`)).toBeInTheDocument();
    }
  });
});

describe("calendarGrid WEEK_TIME_SLOTS (v2.6.15)", () => {
  it("WEEK_TIME_SLOTS 共 15 段（合并夜间 + 上午 + 正午 + 下午 + 合并夜间）", () => {
    expect(WEEK_TIME_SLOTS).toHaveLength(15);
  });

  it("第 0 段：00:00-07:00（夜间合并 7 小时）", () => {
    expect(WEEK_TIME_SLOTS[0].label).toBe("00:00-07:00");
    expect(WEEK_TIME_SLOTS[0].startHour).toBe(0);
    expect(WEEK_TIME_SLOTS[0].endHour).toBe(7);
  });

  it("第 5 段：正午（12:00-13:00）", () => {
    expect(WEEK_TIME_SLOTS[5].label).toBe("正午");
    expect(WEEK_TIME_SLOTS[5].startHour).toBe(12);
    expect(WEEK_TIME_SLOTS[5].endHour).toBe(13);
  });

  it("最后一段（第 14 段）：21:00-00:00（夜间合并 3 小时）", () => {
    expect(WEEK_TIME_SLOTS[14].label).toBe("21:00-00:00");
    expect(WEEK_TIME_SLOTS[14].startHour).toBe(21);
    expect(WEEK_TIME_SLOTS[14].endHour).toBe(24);
  });

  it("hourToSlotIndex：边界映射正确", () => {
    expect(hourToSlotIndex(0)).toBe(0);   // 0 点 → 第 0 段
    expect(hourToSlotIndex(6)).toBe(0);   // 6 点 → 第 0 段（合并段）
    expect(hourToSlotIndex(8)).toBe(1);   // 8 点 → 第 1 段
    expect(hourToSlotIndex(12)).toBe(5);  // 12 点 → 第 5 段（正午）
    expect(hourToSlotIndex(20)).toBe(13); // 20 点 → 第 13 段
    expect(hourToSlotIndex(23)).toBe(14); // 23 点 → 第 14 段
    expect(hourToSlotIndex(7)).toBe(-1);  // 7 点 → -1（不在 15 段内）
  });

  it("hhmmToSlot：8:30 → 第 1 段 + 30 分钟偏移", () => {
    expect(hhmmToSlot("08:30")).toEqual({ slotIdx: 1, minuteOffset: 30 });
  });

  it("hhmmToSlot：9:00 → 第 2 段 + 0 分钟偏移", () => {
    expect(hhmmToSlot("09:00")).toEqual({ slotIdx: 2, minuteOffset: 0 });
  });

  it("hhmmToSlot：14:00 → 第 7 段 + 0 分钟偏移", () => {
    expect(hhmmToSlot("14:00")).toEqual({ slotIdx: 7, minuteOffset: 0 });
  });

  it("hhmmToSlot：21:00 → 第 14 段（21:00-00:00 合并段）+ 0 分钟偏移", () => {
    expect(hhmmToSlot("21:00")).toEqual({ slotIdx: 14, minuteOffset: 0 });
  });

  it("hhmmToSlot：7:00 → null（7 点不在 15 段内）", () => {
    expect(hhmmToSlot("07:00")).toBeNull();
  });

  it("hhmmToSlot：null 输入 → null", () => {
    expect(hhmmToSlot(null)).toBeNull();
  });
});

describe("calendarGrid toLocalDateTimeInputValue (v2.6.15)", () => {
  it("无 Z 后缀（本地时间）→ 直接输出", () => {
    expect(toLocalDateTimeInputValue("2026-07-15T14:44")).toBe("2026-07-15T14:44");
  });

  it("带 Z 后缀（UTC）→ 转本地时区输出", () => {
    // 在 +08:00 环境下：UTC 06:44 → 本地 14:44
    // 在 0 时区：UTC 06:44 → 本地 06:44
    // 用 toBeMatch 而不是 toBe 避免时区影响
    const result = toLocalDateTimeInputValue("2026-07-15T06:44:00.000Z");
    expect(result).toMatch(/^2026-07-15T\d{2}:\d{2}$/);
  });

  it("带秒数（YYYY-MM-DDTHH:mm:ss）→ 截到分钟", () => {
    expect(toLocalDateTimeInputValue("2026-07-15T14:44:30")).toBe("2026-07-15T14:44");
  });

  it("null → 空字符串", () => {
    expect(toLocalDateTimeInputValue(null)).toBe("");
  });

  it("undefined → 空字符串", () => {
    expect(toLocalDateTimeInputValue(undefined)).toBe("");
  });

  it("无效字符串 → 空字符串", () => {
    expect(toLocalDateTimeInputValue("garbage")).toBe("");
  });
});
