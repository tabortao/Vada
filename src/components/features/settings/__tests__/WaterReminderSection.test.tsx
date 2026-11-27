/**
 * WaterReminderSection 组件测试（v2.32.0 / T-3126）
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockPreview = vi.fn();

vi.mock("@/hooks/useWaterReminder", () => ({
  useWaterToday: () => ({
    data: { date: "2026-11-26", total_ml: 750, cups: 3, logs: [] },
  }),
  useWaterRecent: () => ({
    data: [
      { date: "2026-11-26", total_ml: 750 },
      { date: "2026-11-25", total_ml: 250 },
    ],
  }),
  usePreviewWaterReminder: () => ({ mutateAsync: mockPreview }),
}));

import { WaterReminderSection } from "../WaterReminderSection";

function renderSection(overrides: Partial<Parameters<typeof WaterReminderSection>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <WaterReminderSection
      enabled
      startTime="09:00"
      endTime="18:00"
      lunchStart="13:00"
      lunchEnd="14:00"
      intervalMinutes={30}
      cupMl={250}
      drinkCloseSeconds={10}
      standCloseSeconds={10}
      standEnabled
      standDelayMinutes={20}
      onChange={onChange}
      {...overrides}
    />,
  );
  return { onChange };
}

beforeEach(() => {
  mockPreview.mockReset();
  mockPreview.mockResolvedValue(undefined);
});

describe("WaterReminderSection", () => {
  it("切换开关回传 water_reminder_enabled", () => {
    const { onChange } = renderSection();
    fireEvent.click(screen.getByTestId("settings-water-switch"));
    expect(onChange).toHaveBeenCalledWith({ water_reminder_enabled: false });
  });

  it("修改工作/午休时间回传对应字段", () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByTestId("settings-water-start"), {
      target: { value: "08:30" },
    });
    expect(onChange).toHaveBeenCalledWith({ water_start_time: "08:30" });

    fireEvent.change(screen.getByTestId("settings-water-lunch-end"), {
      target: { value: "14:30" },
    });
    expect(onChange).toHaveBeenCalledWith({ water_lunch_end: "14:30" });
  });

  it("修改间隔与单次水量回传数字", () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByTestId("settings-water-interval"), {
      target: { value: "45" },
    });
    expect(onChange).toHaveBeenCalledWith({ water_interval_minutes: 45 });

    fireEvent.change(screen.getByTestId("settings-water-cup"), {
      target: { value: "300" },
    });
    expect(onChange).toHaveBeenCalledWith({ water_cup_ml: 300 });
  });

  it("站立开关与延迟回传", () => {    const { onChange } = renderSection();
    fireEvent.click(screen.getByTestId("settings-water-stand-switch"));
    expect(onChange).toHaveBeenCalledWith({ water_stand_reminder_enabled: false });

    fireEvent.change(screen.getByTestId("settings-water-stand-delay"), {
      target: { value: "25" },
    });
    expect(onChange).toHaveBeenCalledWith({ water_stand_delay_minutes: 25 });
  });

  it("v2.32.1：喝水 / 站立卡片停留秒数回传", () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByTestId("settings-water-close-seconds"), {
      target: { value: "15" },
    });
    expect(onChange).toHaveBeenCalledWith({ water_reminder_auto_close_seconds: 15 });

    fireEvent.change(screen.getByTestId("settings-water-stand-close-seconds"), {
      target: { value: "12" },
    });
    expect(onChange).toHaveBeenCalledWith({ water_stand_auto_close_seconds: 12 });
  });

  it("关闭总开关时输入全部禁用", () => {
    renderSection({ enabled: false });
    expect(screen.getByTestId("settings-water-start")).toBeDisabled();
    expect(screen.getByTestId("settings-water-end")).toBeDisabled();
    expect(screen.getByTestId("settings-water-lunch-start")).toBeDisabled();
    expect(screen.getByTestId("settings-water-lunch-end")).toBeDisabled();
    expect(screen.getByTestId("settings-water-interval")).toBeDisabled();
    expect(screen.getByTestId("settings-water-cup")).toBeDisabled();
    expect(screen.getByTestId("settings-water-stand-delay")).toBeDisabled();
  });

  it("展示今日累计与最近 7 天", () => {
    renderSection();
    expect(screen.getByTestId("settings-water-today")).toHaveTextContent("750ml（3 杯）");
    expect(screen.getByTestId("settings-water-recent")).toHaveTextContent("11-26 · 750ml");
    expect(screen.getByTestId("settings-water-recent")).toHaveTextContent("11-25 · 250ml");
  });

  it("两个预览按钮分别触发 drink / stand 预览", async () => {
    renderSection();
    fireEvent.click(screen.getByTestId("settings-water-preview-drink"));
    await waitFor(() => expect(mockPreview).toHaveBeenCalledWith("drink"));

    fireEvent.click(screen.getByTestId("settings-water-preview-stand"));
    await waitFor(() => expect(mockPreview).toHaveBeenCalledWith("stand"));
  });
});
