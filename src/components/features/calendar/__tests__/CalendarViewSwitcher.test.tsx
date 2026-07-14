/**
 * CalendarViewSwitcher 组件测试（v2.6.12 / T-1061）
 *
 * 覆盖：
 * - 渲染 4 个 Tab：年视图 / 月视图 / 周视图 / 日程视图
 * - 点击各 Tab 触发 onChange
 * - 当前 value 高亮（aria-pressed="true"）
 * - className 透传
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CalendarViewSwitcher, type CalendarViewMode } from "../CalendarViewSwitcher";

describe("CalendarViewSwitcher (v2.6.12 4 tabs)", () => {
  it("渲染 4 个 Tab", () => {
    render(<CalendarViewSwitcher value="month" onChange={() => {}} />);
    expect(screen.getByTestId("cal-view-year")).toBeInTheDocument();
    expect(screen.getByTestId("cal-view-month")).toBeInTheDocument();
    expect(screen.getByTestId("cal-view-week")).toBeInTheDocument();
    expect(screen.getByTestId("cal-view-agenda")).toBeInTheDocument();
  });

  it("点击'年视图'触发 onChange('year')", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<CalendarViewSwitcher value="month" onChange={onChange} />);
    await user.click(screen.getByTestId("cal-view-year"));
    expect(onChange).toHaveBeenCalledWith("year");
  });

  it("点击'周视图'触发 onChange('week')", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<CalendarViewSwitcher value="month" onChange={onChange} />);
    await user.click(screen.getByTestId("cal-view-week"));
    expect(onChange).toHaveBeenCalledWith("week");
  });

  it("点击'日程视图'触发 onChange('agenda')", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<CalendarViewSwitcher value="month" onChange={onChange} />);
    await user.click(screen.getByTestId("cal-view-agenda"));
    expect(onChange).toHaveBeenCalledWith("agenda");
  });

  it("当前 value 高亮（aria-pressed='true'）", () => {
    render(<CalendarViewSwitcher value="week" onChange={() => {}} />);
    expect(screen.getByTestId("cal-view-week")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("cal-view-month")).toHaveAttribute("aria-pressed", "false");
  });

  it("所有 CalendarViewMode 枚举值都受支持", () => {
    const modes: CalendarViewMode[] = ["year", "month", "week", "agenda"];
    for (const m of modes) {
      const { unmount } = render(<CalendarViewSwitcher value={m} onChange={() => {}} />);
      const btn = screen.getByTestId(`cal-view-${m}`);
      expect(btn).toHaveAttribute("aria-pressed", "true");
      unmount();
    }
  });

  it("className 透传", () => {
    const { container } = render(
      <CalendarViewSwitcher value="month" onChange={() => {}} className="my-switcher" />
    );
    expect(container.firstChild).toHaveClass("my-switcher");
  });
});
