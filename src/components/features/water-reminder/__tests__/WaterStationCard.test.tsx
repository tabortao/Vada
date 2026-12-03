/**
 * WaterStationCard 测试
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const mutate = vi.fn();

vi.mock("@/hooks/useWaterReminder", () => ({
  useWaterToday: () => ({
    data: { date: "2026-12-02", total_ml: 1250, cups: 5, logs: [] },
  }),
  useWaterRecent: () => ({
    data: [
      { date: "2026-12-02", total_ml: 1250 },
      { date: "2026-12-01", total_ml: 500 },
    ],
  }),
  useAddWaterLog: () => ({ mutate, isPending: false }),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: { water_cup_ml: 250 } }),
}));

import { WaterStationCard } from "../WaterStationCard";

beforeEach(() => {
  mutate.mockReset();
});

describe("WaterStationCard", () => {
  it("展示今日累计、杯数与 7 天图表", () => {
    render(<WaterStationCard />);
    expect(screen.getByTestId("water-station-card")).toBeInTheDocument();
    expect(screen.getByTestId("water-today-total")).toHaveTextContent("1250");
    expect(screen.getByTestId("water-today-cups")).toHaveTextContent("5 杯");
    expect(screen.getByTestId("water-7day-chart")).toBeInTheDocument();
  });

  it("点击「喝一杯」按设置的单次水量记录", () => {
    render(<WaterStationCard />);
    fireEvent.click(screen.getByTestId("water-quick-add"));
    expect(mutate).toHaveBeenCalledWith(250);
  });
});
