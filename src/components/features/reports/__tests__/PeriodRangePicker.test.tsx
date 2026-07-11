// PeriodRangePicker 组件测试（T-1027 / v2.4.0）

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PeriodRangePicker } from "../PeriodRangePicker";

describe("PeriodRangePicker", () => {
  it("renders weekly select with current week", () => {
    render(<PeriodRangePicker reportType="weekly" value={null} onChange={() => {}} />);
    const sel = screen.getByTestId("period-select-weekly");
    expect(sel).toBeInTheDocument();
    // 选项数量：12 周
    expect(sel.querySelectorAll("option").length).toBe(12);
  });

  it("renders monthly select with current month", () => {
    render(<PeriodRangePicker reportType="monthly" value={null} onChange={() => {}} />);
    const sel = screen.getByTestId("period-select-monthly");
    expect(sel).toBeInTheDocument();
    expect(sel.querySelectorAll("option").length).toBe(12);
  });

  it("renders yearly select with 7 years", () => {
    render(<PeriodRangePicker reportType="yearly" value={null} onChange={() => {}} />);
    const sel = screen.getByTestId("period-select-yearly");
    expect(sel).toBeInTheDocument();
    expect(sel.querySelectorAll("option").length).toBe(7);
  });

  it("renders adhoc picker with two date inputs", () => {
    render(<PeriodRangePicker reportType="adhoc" value={null} onChange={() => {}} />);
    expect(screen.getByTestId("adhoc-start")).toBeInTheDocument();
    expect(screen.getByTestId("adhoc-end")).toBeInTheDocument();
  });

  it("triggers onChange when weekly option changes", () => {
    const onChange = vi.fn();
    render(<PeriodRangePicker reportType="weekly" value={null} onChange={onChange} />);
    const sel = screen.getByTestId("period-select-weekly");
    // 选第二项（上一周）
    const options = sel.querySelectorAll("option");
    const prevWeekKey = options[1]?.value;
    if (prevWeekKey) {
      fireEvent.change(sel, { target: { value: prevWeekKey } });
      expect(onChange).toHaveBeenCalledTimes(1);
      const arg = onChange.mock.calls[0][0];
      expect(arg.key).toBe(prevWeekKey);
      expect(arg.start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(arg.end).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("triggers onChange when monthly option changes", () => {
    const onChange = vi.fn();
    render(<PeriodRangePicker reportType="monthly" value={null} onChange={onChange} />);
    const sel = screen.getByTestId("period-select-monthly");
    const options = sel.querySelectorAll("option");
    const prevMonthKey = options[1]?.value;
    if (prevMonthKey) {
      fireEvent.change(sel, { target: { value: prevMonthKey } });
      expect(onChange).toHaveBeenCalled();
    }
  });

  it("triggers onChange when yearly option changes", () => {
    const onChange = vi.fn();
    render(<PeriodRangePicker reportType="yearly" value={null} onChange={onChange} />);
    const sel = screen.getByTestId("period-select-yearly");
    const options = sel.querySelectorAll("option");
    const prevYearKey = options[1]?.value;
    if (prevYearKey) {
      fireEvent.change(sel, { target: { value: prevYearKey } });
      expect(onChange).toHaveBeenCalled();
    }
  });

  it("adhoc picker calls onChange with null when start > end", () => {
    const onChange = vi.fn();
    render(<PeriodRangePicker reportType="adhoc" value={null} onChange={onChange} />);
    const startInput = screen.getByTestId("adhoc-start");
    const endInput = screen.getByTestId("adhoc-end");
    // start > end 应当返回 null
    fireEvent.change(startInput, { target: { value: "2026-07-10" } });
    fireEvent.change(endInput, { target: { value: "2026-07-01" } });
    // 最后一次调用应为 null
    const lastCall = onChange.mock.calls[onChange.mock.calls.length - 1][0];
    expect(lastCall).toBeNull();
  });
});
