import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PomodoroTimer } from "../PomodoroTimer";

// 模拟 hooks
const mockStats = vi.fn();
const mockStart = vi.fn();
const mockStop = vi.fn();
const mockSettings = vi.fn();

vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => ({ data: mockStats() }),
  useStartFocus: () => ({ mutate: mockStart, isPending: false }),
  useStopFocus: () => ({ mutate: mockStop, isPending: false }),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: mockSettings() }),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  mockStats.mockReset();
  mockStart.mockReset();
  mockStop.mockReset();
  mockSettings.mockReset();
  // 默认 25 分钟
  mockSettings.mockReturnValue({ pomodoro_default_minutes: 25 });
});

describe("PomodoroTimer", () => {
  it("renders title and default 25:00 countdown when no task", () => {
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<PomodoroTimer />));
    expect(screen.getByText("番茄钟")).toBeInTheDocument();
    expect(screen.getByTestId("pomodoro-timer")).toHaveTextContent("25:00");
    expect(screen.getByText("请先在任务台选择一个任务")).toBeInTheDocument();
  });

  it("start button disabled when no task", () => {
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<PomodoroTimer />));
    const btn = screen.getByTestId("pomodoro-start");
    expect(btn).toBeDisabled();
  });

  it("start button enabled when task provided", () => {
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<PomodoroTimer taskId="t1" taskTitle="Task One" />));
    const btn = screen.getByTestId("pomodoro-start");
    expect(btn).not.toBeDisabled();
    expect(screen.getByText("Task One")).toBeInTheDocument();
  });

  it("clicking start calls useStartFocus with pomodoro mode", () => {
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<PomodoroTimer taskId="t1" taskTitle="T" />));
    fireEvent.click(screen.getByTestId("pomodoro-start"));
    expect(mockStart).toHaveBeenCalledWith({ task_id: "t1", mode: "pomodoro" });
  });

  it("shows stop button when current session matches task", () => {
    mockStats.mockReturnValue({
      current_session: {
        id: "s1",
        task_id: "t1",
        project_id: "p1",
        started_at: new Date().toISOString(),
        ended_at: null,
        duration_min: 0,
        mode: "pomodoro",
        interrupted: false,
        interrupt_reason: null,
        note: null,
      },
    });
    render(wrap(<PomodoroTimer taskId="t1" taskTitle="T" />));
    expect(screen.getByTestId("pomodoro-stop")).toBeInTheDocument();
    expect(screen.queryByTestId("pomodoro-start")).not.toBeInTheDocument();
  });

  it("clicking stop calls useStopFocus with interrupted=true (countdown > 0)", () => {
    mockStats.mockReturnValue({
      current_session: {
        id: "s1",
        task_id: "t1",
        project_id: "p1",
        started_at: new Date().toISOString(),
        ended_at: null,
        duration_min: 0,
        mode: "pomodoro",
        interrupted: false,
        interrupt_reason: null,
        note: null,
      },
    });
    render(wrap(<PomodoroTimer taskId="t1" taskTitle="T" />));
    fireEvent.click(screen.getByTestId("pomodoro-stop"));
    expect(mockStop).toHaveBeenCalledWith(
      expect.objectContaining({ id: "s1", interrupted: true })
    );
  });

  it("does not show stop button when current session belongs to other task", () => {
    mockStats.mockReturnValue({
      current_session: {
        id: "s1",
        task_id: "t-other",
        project_id: "p1",
        started_at: new Date().toISOString(),
        ended_at: null,
        duration_min: 0,
        mode: "pomodoro",
        interrupted: false,
        interrupt_reason: null,
        note: null,
      },
    });
    render(wrap(<PomodoroTimer taskId="t1" taskTitle="T" />));
    expect(screen.getByTestId("pomodoro-start")).toBeInTheDocument();
    expect(screen.queryByTestId("pomodoro-stop")).not.toBeInTheDocument();
  });

  it("uses pomodoro_default_minutes from settings (45 min)", () => {
    mockSettings.mockReturnValue({ pomodoro_default_minutes: 45 });
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<PomodoroTimer taskId="t1" taskTitle="T" />));
    expect(screen.getByTestId("pomodoro-timer")).toHaveTextContent("45:00");
  });

  it("falls back to 25 when settings is undefined", () => {
    mockSettings.mockReturnValue(undefined);
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<PomodoroTimer taskId="t1" taskTitle="T" />));
    expect(screen.getByTestId("pomodoro-timer")).toHaveTextContent("25:00");
  });
});
