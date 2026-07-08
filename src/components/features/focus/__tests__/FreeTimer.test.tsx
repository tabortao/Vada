import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FreeTimer } from "../FreeTimer";

// 模拟 hooks
const mockStats = vi.fn();
const mockStart = vi.fn();
const mockStop = vi.fn();

vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => ({ data: mockStats() }),
  useStartFocus: () => ({ mutate: mockStart, isPending: false }),
  useStopFocus: () => ({ mutate: mockStop, isPending: false }),
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  mockStats.mockReset();
  mockStart.mockReset();
  mockStop.mockReset();
});

describe("FreeTimer", () => {
  it("renders title and 00:00 when no task", () => {
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<FreeTimer />));
    expect(screen.getByText("自由计时")).toBeInTheDocument();
    expect(screen.getByTestId("free-timer")).toHaveTextContent("00:00");
    expect(screen.getByText("请先在任务台选择一个任务")).toBeInTheDocument();
  });

  it("start button disabled when no task", () => {
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<FreeTimer />));
    expect(screen.getByTestId("free-start")).toBeDisabled();
  });

  it("start button enabled when task provided", () => {
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<FreeTimer taskId="t1" taskTitle="Task One" />));
    expect(screen.getByTestId("free-start")).not.toBeDisabled();
    expect(screen.getByText("Task One")).toBeInTheDocument();
  });

  it("clicking start calls useStartFocus with free mode", () => {
    mockStats.mockReturnValue({ current_session: null });
    render(wrap(<FreeTimer taskId="t1" taskTitle="T" />));
    fireEvent.click(screen.getByTestId("free-start"));
    expect(mockStart).toHaveBeenCalledWith({ task_id: "t1", mode: "free" });
  });

  it("shows stop button when current free session matches task", () => {
    mockStats.mockReturnValue({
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
    render(wrap(<FreeTimer taskId="t1" taskTitle="T" />));
    expect(screen.getByTestId("free-stop")).toBeInTheDocument();
    expect(screen.queryByTestId("free-start")).not.toBeInTheDocument();
  });

  it("clicking stop calls useStopFocus with note when provided", () => {
    mockStats.mockReturnValue({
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
    render(wrap(<FreeTimer taskId="t1" taskTitle="T" />));
    const noteInput = screen.getByTestId("free-note");
    fireEvent.change(noteInput, { target: { value: "完成了首版" } });
    fireEvent.click(screen.getByTestId("free-stop"));
    expect(mockStop).toHaveBeenCalledWith(
      expect.objectContaining({ id: "s1", note: "完成了首版" })
    );
  });

  it("clicking stop without note passes null note", () => {
    mockStats.mockReturnValue({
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
    render(wrap(<FreeTimer taskId="t1" taskTitle="T" />));
    fireEvent.click(screen.getByTestId("free-stop"));
    expect(mockStop).toHaveBeenCalledWith(
      expect.objectContaining({ id: "s1", note: null })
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
        mode: "free",
        interrupted: false,
        interrupt_reason: null,
        note: null,
      },
    });
    render(wrap(<FreeTimer taskId="t1" taskTitle="T" />));
    expect(screen.getByTestId("free-start")).toBeInTheDocument();
    expect(screen.queryByTestId("free-stop")).not.toBeInTheDocument();
  });

  it("does not match stop button for pomodoro mode session (cross-mode guard)", () => {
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
    render(wrap(<FreeTimer taskId="t1" taskTitle="T" />));
    expect(screen.getByTestId("free-start")).toBeInTheDocument();
    expect(screen.queryByTestId("free-stop")).not.toBeInTheDocument();
  });
});
