import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FocusStatsCard } from "../FocusStatsCard";

const mockStats = vi.fn();
vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => ({ data: mockStats() }),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  mockStats.mockReset();
});

describe("FocusStatsCard", () => {
  it("renders empty state when stats is undefined", () => {
    mockStats.mockReturnValue(undefined);
    render(wrap(<FocusStatsCard />));
    expect(screen.getByText("专注统计")).toBeInTheDocument();
    // 空数据时显示 "0 分钟" / "0 次"（4 个统计 cell）
    expect(screen.getAllByText(/^0 分钟$/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/^0 次$/).length).toBeGreaterThanOrEqual(2);
  });

  it("renders today and week values from stats (under 1 hour)", () => {
    mockStats.mockReturnValue({
      today_total_min: 45,
      today_session_count: 3,
      week_total_min: 50,
      week_session_count: 4,
      current_session: null,
    });
    render(wrap(<FocusStatsCard />));
    expect(screen.getByTestId("today-min")).toHaveTextContent("45 分钟");
    expect(screen.getByTestId("today-count")).toHaveTextContent("3 次");
    expect(screen.getByTestId("week-min")).toHaveTextContent("50 分钟");
    expect(screen.getByTestId("week-count")).toHaveTextContent("4 次");
  });

  it("converts large minutes to hours for display", () => {
    mockStats.mockReturnValue({
      today_total_min: 130, // 2h 10min
      today_session_count: 5,
      week_total_min: 1500, // 25h
      week_session_count: 40,
      current_session: null,
    });
    render(wrap(<FocusStatsCard />));
    expect(screen.getByTestId("today-min")).toHaveTextContent("2 小时 10 分钟");
    expect(screen.getByTestId("week-min")).toHaveTextContent("25 小时 0 分钟");
  });

  it("shows running badge when current_session is present", () => {
    mockStats.mockReturnValue({
      today_total_min: 0,
      today_session_count: 0,
      week_total_min: 0,
      week_session_count: 0,
      current_session: {
        id: "s1",
        task_id: "t1",
        project_id: "p1",
        started_at: new Date().toISOString(),
        ended_at: null,
        duration_min: 0,
        mode: "free",
        interrupted: false,
        interrupt_reason: null,
        note: null,
      },
    });
    render(wrap(<FocusStatsCard />));
    expect(screen.getByTestId("running-badge")).toBeInTheDocument();
    expect(screen.getByText("运行中")).toBeInTheDocument();
  });

  it("does not show running badge when no current session", () => {
    mockStats.mockReturnValue({
      today_total_min: 0,
      today_session_count: 0,
      week_total_min: 0,
      week_session_count: 0,
      current_session: null,
    });
    render(wrap(<FocusStatsCard />));
    expect(screen.queryByTestId("running-badge")).not.toBeInTheDocument();
  });

  it("shows 0 for all stats when zero values", () => {
    mockStats.mockReturnValue({
      today_total_min: 0,
      today_session_count: 0,
      week_total_min: 0,
      week_session_count: 0,
      current_session: null,
    });
    render(wrap(<FocusStatsCard />));
    expect(screen.getByTestId("today-min")).toHaveTextContent("0 分钟");
    expect(screen.getByTestId("today-count")).toHaveTextContent("0 次");
  });
});
