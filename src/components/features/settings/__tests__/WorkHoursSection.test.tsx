/**
 * WorkHoursSection 组件测试（v2.31.0 / T-3125）
 *
 * 覆盖：
 * - 开关切换回传 work_reminder_enabled
 * - 修改上下班时间回传对应字段
 * - 关闭开关时时间输入禁用
 * - 「预览效果」调用 work_reminder_preview
 * - 预览失败时 toast.error 提示
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockCall = vi.fn();
const mockToastError = vi.fn();

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

vi.mock("sonner", () => ({
  toast: { error: (...args: unknown[]) => mockToastError(...args) },
}));

import { WorkHoursSection } from "../WorkHoursSection";

function renderSection(overrides: Partial<Parameters<typeof WorkHoursSection>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <WorkHoursSection
      enabled
      startTime="09:00"
      lunchTime="11:30"
      afternoonTime="14:05"
      endTime="18:00"
      autoCloseSeconds={5}
      onChange={onChange}
      {...overrides}
    />,
  );
  return { onChange };
}

beforeEach(() => {
  mockCall.mockReset();
  mockCall.mockResolvedValue(undefined);
  mockToastError.mockReset();
});

describe("WorkHoursSection", () => {
  it("切换启用开关回传 work_reminder_enabled", () => {
    const { onChange } = renderSection({ enabled: false });
    fireEvent.click(screen.getByTestId("settings-work-reminder-switch"));
    expect(onChange).toHaveBeenCalledWith({ work_reminder_enabled: true });
  });

  it("v2.32.1：卡片停留秒数回传", () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByTestId("settings-work-auto-close"), {
      target: { value: "8" },
    });
    expect(onChange).toHaveBeenCalledWith({ work_reminder_auto_close_seconds: 8 });
  });

  it("修改上班时间回传 work_start_time", () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByTestId("settings-work-start"), {
      target: { value: "10:30" },
    });
    expect(onChange).toHaveBeenCalledWith({ work_start_time: "10:30" });
  });

  it("修改午休时间回传 work_lunch_time", () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByTestId("settings-work-lunch"), {
      target: { value: "11:45" },
    });
    expect(onChange).toHaveBeenCalledWith({ work_lunch_time: "11:45" });
  });

  it("修改下午上班时间回传 work_afternoon_time", () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByTestId("settings-work-afternoon"), {
      target: { value: "14:20" },
    });
    expect(onChange).toHaveBeenCalledWith({ work_afternoon_time: "14:20" });
  });

  it("修改下班时间回传 work_end_time", () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByTestId("settings-work-end"), {
      target: { value: "19:45" },
    });
    expect(onChange).toHaveBeenCalledWith({ work_end_time: "19:45" });
  });

  it("关闭开关时四个时间输入均禁用", () => {
    renderSection({ enabled: false });
    expect(screen.getByTestId("settings-work-start")).toBeDisabled();
    expect(screen.getByTestId("settings-work-lunch")).toBeDisabled();
    expect(screen.getByTestId("settings-work-afternoon")).toBeDisabled();
    expect(screen.getByTestId("settings-work-end")).toBeDisabled();
  });

  it("点击「预览效果」调用 work_reminder_preview", async () => {
    renderSection();
    fireEvent.click(screen.getByTestId("settings-work-preview"));
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("work_reminder_preview"),
    );
  });

  it("预览失败时通过 toast 提示错误", async () => {
    mockCall.mockRejectedValueOnce(new Error("窗口创建失败"));
    renderSection();
    fireEvent.click(screen.getByTestId("settings-work-preview"));
    await waitFor(() => expect(mockToastError).toHaveBeenCalled());
    expect(String(mockToastError.mock.calls[0][0])).toContain("预览失败");
  });
});
