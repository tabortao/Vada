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
  hhmmToSlot,
  hourToSlotIndex,
  toLocalDateTimeInputValue,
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

  it("任务块显示'HH:mm - HH:mm'时间段格式（默认 1 小时）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00", title: "晨跑" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    expect(block.textContent).toContain("08:00 - 09:00");
    expect(block.getAttribute("title")).toContain("08:00 - 09:00");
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

  it("v2.6.15：任务块高度按默认 1 小时计算（≈ SLOT_HEIGHT - 4）", () => {
    const t = makeTask({ id: "t1", due_date: "2026-07-15T08:00:00" });
    render(<CalendarWeekView cursor={new Date(2026, 6, 15)} tasks={[t]} projects={projects} />);
    const block = screen.getByTestId("cal-week-task-t1");
    // 高度 = 56 - 4 = 52
    expect(block.style.height).toBe("52px");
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
    // 顶部色块（div.h-1.w-3）应为项目色
    const colorBar = block.querySelector("div.h-1");
    expect(colorBar).toBeInTheDocument();
    expect((colorBar as HTMLElement).style.backgroundColor).toBe("rgb(91, 91, 214)");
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
