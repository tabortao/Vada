/**
 * CalendarView 组件测试
 *
 * 覆盖：
 * - 渲染月历标题（如"2026 年 7 月"）
 * - 渲染周一到周日的列头
 * - 任务按 due_date 落在对应日期格
 * - 无 due_date 的任务按 created_at 兜底显示在创建日期当天
 * - 点击上一月 / 下一月按钮切换月份
 * - 点击任务触发 onEdit
 * - 任务数 > 3 时显示"+N"
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarView } from "../CalendarView";
import type { Task } from "@/types/task";

function makeTask(id: string, due: string, title: string): Task {
  return {
    id,
    project_id: "p1",
    title,
    description: null,
    priority: 2,
    status: "todo",
    due_date: due,
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-01T00:00:00.000Z",
    tag_ids: [],
  };
}

describe("CalendarView", () => {
  it("渲染月历标题", () => {
    render(<CalendarView tasks={[]} initialDate={new Date(2026, 6, 1)} />);
    expect(screen.getByText(/2026.*7.*月/)).toBeInTheDocument();
  });

  it("渲染 7 天列头", () => {
    render(<CalendarView tasks={[]} initialDate={new Date(2026, 6, 1)} />);
    // 默认中文：一/二/三/四/五/六/日
    const headers = ["一", "二", "三", "四", "五", "六", "日"];
    for (const h of headers) {
      expect(screen.getByText(h, { exact: false })).toBeInTheDocument();
    }
  });

  it("把任务按 due_date 分发到对应日期格", () => {
    const tasks = [
      makeTask("t1", "2026-07-15T00:00:00.000Z", "中期评审"),
      makeTask("t2", "2026-07-15T12:00:00.000Z", "终稿"),
      makeTask("t3", "2026-07-20T00:00:00.000Z", "月报"),
    ];
    render(<CalendarView tasks={tasks} initialDate={new Date(2026, 6, 1)} />);

    const day15 = screen.getByTestId("cal-day-2026-07-15");
    expect(within(day15).getByText("中期评审")).toBeInTheDocument();
    expect(within(day15).getByText("终稿")).toBeInTheDocument();

    const day20 = screen.getByTestId("cal-day-2026-07-20");
    expect(within(day20).getByText("月报")).toBeInTheDocument();
  });

  it("同一日期任务 >3 时显示 '+N'", () => {
    const tasks = [
      makeTask("t1", "2026-07-15T00:00:00.000Z", "A"),
      makeTask("t2", "2026-07-15T00:00:00.000Z", "B"),
      makeTask("t3", "2026-07-15T00:00:00.000Z", "C"),
      makeTask("t4", "2026-07-15T00:00:00.000Z", "D"),
      makeTask("t5", "2026-07-15T00:00:00.000Z", "E"),
    ];
    render(<CalendarView tasks={tasks} initialDate={new Date(2026, 6, 1)} />);

    const day15 = screen.getByTestId("cal-day-2026-07-15");
    expect(within(day15).getByText("+2")).toBeInTheDocument();
  });

  it("点击'下一月'按钮切换到 8 月", async () => {
    const user = userEvent.setup();
    render(<CalendarView tasks={[]} initialDate={new Date(2026, 6, 1)} />);
    await user.click(screen.getByRole("button", { name: /下.*月/ }));
    expect(screen.getByText(/2026.*8.*月/)).toBeInTheDocument();
  });

  it("点击'上一月'按钮切换到 6 月", async () => {
    const user = userEvent.setup();
    render(<CalendarView tasks={[]} initialDate={new Date(2026, 6, 15)} />);
    await user.click(screen.getByRole("button", { name: /上.*月/ }));
    expect(screen.getByText(/2026.*6.*月/)).toBeInTheDocument();
  });

  it("点击任务优先触发 onOpenDetail（fallback 到 onEdit）", async () => {
    const onEdit = vi.fn();
    const onOpenDetail = vi.fn();
    const user = userEvent.setup();
    const tasks = [makeTask("t1", "2026-07-15T00:00:00.000Z", "中期评审")];
    render(
      <CalendarView
        tasks={tasks}
        initialDate={new Date(2026, 6, 1)}
        onEdit={onEdit}
        onOpenDetail={onOpenDetail}
      />
    );
    const day15 = screen.getByTestId("cal-day-2026-07-15");
    await user.click(within(day15).getByText("中期评审"));
    expect(onOpenDetail).toHaveBeenCalledWith("t1");
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("没有 onOpenDetail 时回退到 onEdit", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    const tasks = [makeTask("t1", "2026-07-15T00:00:00.000Z", "中期评审")];
    render(
      <CalendarView
        tasks={tasks}
        initialDate={new Date(2026, 6, 1)}
        onEdit={onEdit}
      />
    );
    const day15 = screen.getByTestId("cal-day-2026-07-15");
    await user.click(within(day15).getByText("中期评审"));
    expect(onEdit).toHaveBeenCalledWith("t1");
  });

  it("无 due_date 的任务按 created_at 兜底显示在创建日期当天", () => {
    // t2 无 due_date，但 created_at = 2026-07-01，应落在 7 月 1 日格
    const t1 = makeTask("t1", "2026-07-15T00:00:00.000Z", "有截止日期");
    const t2 = makeTask("t2", "2026-07-15T00:00:00.000Z", "无截止日期");
    t2.due_date = null;
    // 把 t2 的 created_at 设到 7 月 5 日，验证它落在 5 日而不是 15 日
    t2.created_at = "2026-07-05T08:30:00.000Z";
    render(
      <CalendarView
        tasks={[t1, t2]}
        initialDate={new Date(2026, 6, 1)}
      />
    );

    // t1 落在 15 日
    const day15 = screen.getByTestId("cal-day-2026-07-15");
    expect(within(day15).getByText("有截止日期")).toBeInTheDocument();
    // t2 不应在 15 日
    expect(within(day15).queryByText("无截止日期")).not.toBeInTheDocument();
    // t2 应落在 5 日
    const day5 = screen.getByTestId("cal-day-2026-07-05");
    expect(within(day5).getByText("无截止日期")).toBeInTheDocument();
  });

  it("无 due_date 且无 created_at 的任务不出现在月历上", () => {
    // 极端兜底：created_at 也为 null 时不应渲染（理论上不会出现，但函数应安全返回 null）
    const t = makeTask("t1", "2026-07-15T00:00:00.000Z", "异常任务");
    t.due_date = null;
    t.created_at = null as unknown as string;
    render(
      <CalendarView
        tasks={[t]}
        initialDate={new Date(2026, 6, 1)}
      />
    );
    // 月历上不应有该任务标题
    expect(screen.queryByText("异常任务")).not.toBeInTheDocument();
  });
});
