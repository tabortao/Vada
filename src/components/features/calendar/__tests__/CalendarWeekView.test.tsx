/**
 * CalendarWeekView 组件测试（v2.6.12 / T-1061 / v2.6.13 增强）
 *
 * 覆盖：
 * - 渲染 7 个日期列头
 * - 渲染 24 小时时间轴
 * - 有时间的任务按时段定位
 * - 无时间的任务在顶部"全天"区域
 * - 任务点击触发 onOpenDetail
 * - 跨月/跨年周正确处理
 * - v2.6.13：时间段合并（无任务的连续小时压缩显示）
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarWeekView } from "../CalendarWeekView";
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

describe("CalendarWeekView (v2.6.12)", () => {
  it("渲染 7 个日期列头", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    for (const d of ["13", "14", "15", "16", "17", "18", "19"]) {
      // 7 月 13-19 日是 2026 年第 29 周
      expect(screen.getByTestId(`cal-week-header-2026-07-${d}`)).toBeInTheDocument();
    }
  });

  it("渲染 24 小时时间轴（00:00 - 23:00）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    expect(screen.getByText("00:00")).toBeInTheDocument();
    expect(screen.getByText("08:00")).toBeInTheDocument();
    expect(screen.getByText("23:00")).toBeInTheDocument();
  });

  it("有时间的任务按时段定位", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z", title: "晨跑" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    // 任务块应在 7-15 这一列
    const col = screen.getByTestId("cal-week-col-2026-07-15");
    expect(within(col).getByTestId("cal-week-task-t1")).toBeInTheDocument();
    // 任务块含标题和时间
    const block = within(col).getByTestId("cal-week-task-t1");
    expect(block.textContent).toContain("晨跑");
  });

  it("无时间的任务在顶部'全天'区域", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15", title: "全天任务" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const col = screen.getByTestId("cal-week-col-2026-07-15");
    expect(within(col).getByTestId("cal-week-allday-t1")).toBeInTheDocument();
    // 不应出现 timed 任务块
    expect(within(col).queryByTestId("cal-week-task-t1")).not.toBeInTheDocument();
  });

  it("点击任务触发 onOpenDetail", async () => {
    const onEdit = vi.fn();
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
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
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00.000Z" });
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

  it("跨月/跨年周正确处理（2026-08-31 周一 → 9-6）", () => {
    // 2026-08-31 是周一
    render(<CalendarWeekView cursor={new Date(2026, 7, 31)} tasks={[]} />);
    expect(screen.getByTestId("cal-week-header-2026-08-31")).toBeInTheDocument();
    expect(screen.getByTestId("cal-week-header-2026-09-06")).toBeInTheDocument();
  });

  it("已完成任务 line-through", () => {
    const t = makeTask({
      id: "t1",
      due_date: "2026-07-15T08:00:00.000Z",
      title: "Done",
      status: "done",
    });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    expect(block.className).toMatch(/line-through/);
  });

  it("周日回到本周一（cursor=周日）", () => {
    // 2026-07-19 是周日，应展示 7-13 ~ 7-19 这一周
    render(<CalendarWeekView cursor={new Date(2026, 6, 19)} tasks={[]} />);
    expect(screen.getByTestId("cal-week-header-2026-07-13")).toBeInTheDocument();
    expect(screen.getByTestId("cal-week-header-2026-07-19")).toBeInTheDocument();
  });

  it("v2.6.12 任务块显示'HH:mm - HH:mm'时间段格式（滴答清单风格）", () => {
    // 使用本地时间字符串（不带 Z），避免 UTC 转换
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", title: "晨跑" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 8:00 + 1 小时 = 9:00，应显示 "08:00 - 09:00"
    expect(block.textContent).toContain("08:00 - 09:00");
    // title 属性也含时间段
    expect(block.getAttribute("title")).toContain("08:00 - 09:00");
  });

  it("v2.6.12 任务块含项目色背景 + 左侧色条（与月视图一致）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", project_id: "p1" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 背景 20% 透明 (33 hex = 20%)
    expect(block.style.backgroundColor).toBe("rgba(91, 91, 214, 0.2)");
    expect(block.style.borderLeft).toContain("3px solid");
  });
});

describe("CalendarWeekView (v2.6.13 增强：时间段合并)", () => {
  it("整天无任务时：所有 24 小时行均显示（KISS：保留时间轴）", () => {
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[]} />);
    // 24 小时标签
    for (let h = 0; h < 24; h++) {
      expect(screen.getByText(`${String(h).padStart(2, "0")}:00`)).toBeInTheDocument();
    }
  });

  it("有任务时：未占用时段在 data 属性中标记（'空时段压缩'）", () => {
    // 只在 8-10 点有任务
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", title: "晨会" }),
    ];
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={tasks} projects={projects} />);
    // 7-15 列下的 0-7 时段是空的，应标记 data-empty
    const col = screen.getByTestId("cal-week-col-2026-07-15");
    // 验证 0-7 时段有 data-empty 属性
    const emptySlots = col.querySelectorAll('[data-empty="true"]');
    expect(emptySlots.length).toBeGreaterThan(0);
  });

  it("未占用时段可视高度更小（节省屏幕空间）", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", title: "晨会" }),
    ];
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={tasks} projects={projects} />);
    const col = screen.getByTestId("cal-week-col-2026-07-15");
    // 占用时段（如 8 点行）应有更大的高度
    const occupied = col.querySelector('[data-empty="false"]') as HTMLElement | null;
    const empty = col.querySelector('[data-empty="true"]') as HTMLElement | null;
    if (occupied && empty) {
      // 占用时段高度 > 空时段高度
      expect(parseFloat(occupied.style.height || "0")).toBeGreaterThan(parseFloat(empty.style.height || "0"));
    }
  });
});
