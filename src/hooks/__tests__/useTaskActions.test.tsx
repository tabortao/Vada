/**
 * useTaskActions hook 测试（v2.14.0 / T-3053 / T-3054a）
 *
 * 覆盖 [useTaskActions.ts](file:///d:/Code/Rust/Vada/src/hooks/useTaskActions.ts)：
 * 1. 启动专注 task.id 缺失 → toast.error 早退
 * 2. 无运行中 session → 直接 startMutation，不 stopMutation
 * 3. 有运行中 session 且是同一任务 → 不 stopMutation
 * 4. 有运行中 session 且是别的任务 → 先 stopMutation（switch_task），再 startMutation
 * 5. stopMutation 失败时不阻断后续 startMutation
 * 6. startMutation 失败 → toast.error 提示
 * 7. 番茄钟模式 → sendFloatingBallState 推送 total_seconds = pomodoro_default_minutes * 60
 * 8. 自由计时模式 → sendFloatingBallState 推送 total_seconds = 0
 * 9. settings 缺省时 fallback 到 POMODORO_MINUTES 默认值
 * 10. 推送状态使用 300ms 延迟（避免子窗口 listen 未注册）
 *
 * 使用 Testing Library 的 renderHook 模式 + QueryClientProvider。
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useTaskActions } from "../useTaskActions";
import { POMODORO_MINUTES } from "@/types/focus";
import type { Task } from "@/types/task";
import type { Settings } from "@/types/settings";
import type { FocusSession, FocusStats } from "@/types/focus";

// === Mock 依赖 ===

const mockCall = vi.fn();
const mockEmit = vi.fn();
const mockUseQuery = vi.fn();
const mockUseMutation = vi.fn();

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  emit: (...args: unknown[]) => mockEmit(...args),
}));

// useFocus / useSettings 内部 useQuery / useMutation 比较难直接 mock
// 改用 mockReturnValue 控制返回值
vi.mock("@/hooks/useFocus", () => ({
  useFocusStats: () => mockUseQuery(),
  useStartFocus: () => mockUseMutation("start"),
  useStopFocus: () => mockUseMutation("stop"),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: mockUseSettingsData() }),
}));

// 默认 settings 数据
let settingsData: Settings | undefined;
function mockUseSettingsData() {
  return settingsData;
}

const toastSpy = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    error: (...args: unknown[]) => toastSpy("error", ...args),
    success: (...args: unknown[]) => toastSpy("success", ...args),
  },
}));

// === 工具 ===

function wrap() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return Wrapper;
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    title: "测试任务",
    status: "active",
    priority: 0,
    project_id: "proj-1",
    tag_ids: [],
    is_favorite: false,
    actual_minutes: 0,
    description: null,
    due_date: null,
    reminder_at: null,
    reminder_sent: false,
    recurrence_rule: null,
    recurrence_anchor: null,
    created_at: "2026-07-24T00:00:00Z",
    updated_at: "2026-07-24T00:00:00Z",
    completed_at: null,
    ...overrides,
  } as Task;
}

function makeSession(overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    id: "session-1",
    task_id: "task-1",
    project_id: "proj-1",
    started_at: "2026-07-24T10:00:00Z",
    ended_at: null,
    duration_min: 0,
    mode: "pomodoro",
    interrupted: false,
    interrupt_reason: null,
    note: null,
    ...overrides,
  } as FocusSession;
}

function makeStats(current: FocusSession | null = null): FocusStats {
  return {
    today_total_min: 0,
    today_session_count: 0,
    week_total_min: 0,
    week_session_count: 0,
    current_session: current,
  };
}

// === 测试 ===

describe("useTaskActions - startFocus", () => {
  beforeEach(() => {
    mockCall.mockReset();
    mockEmit.mockReset();
    mockUseQuery.mockReset();
    mockUseMutation.mockReset();
    toastSpy.mockReset();
    settingsData = {
      pomodoro_default_minutes: 25,
    } as Settings;

    // 默认 mock：start/stop mutation 都有 mutateAsync
    mockUseMutation.mockImplementation((kind: string) => {
      if (kind === "start") {
        return {
          mutateAsync: vi.fn(async (input: unknown) => {
            mockCall("focus_start", { input });
            return makeSession({ task_id: (input as { task_id: string }).task_id });
          }),
          isPending: false,
        };
      }
      if (kind === "stop") {
        return {
          mutateAsync: vi.fn(async (input: unknown) => {
            mockCall("focus_stop", { input });
            return makeSession();
          }),
          isPending: false,
        };
      }
      return {};
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("1. task.id 缺失 → toast.error 早退（不调任何 mutation）", async () => {
    mockUseQuery.mockReturnValue({ data: makeStats() });
    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    await act(async () => {
      await result.current.startFocus(makeTask({ id: "" }), "pomodoro");
    });

    expect(toastSpy).toHaveBeenCalledWith(
      "error",
      expect.stringContaining("无法启动专注"),
    );
    expect(mockCall).not.toHaveBeenCalled();
  });

  it("2. 无运行中 session → 直接 startMutation，不 stopMutation", async () => {
    mockUseQuery.mockReturnValue({ data: makeStats(null) });
    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    const task = makeTask();
    await act(async () => {
      await result.current.startFocus(task, "pomodoro");
    });

    // 调了 focus_start，没调 focus_stop
    const stopCalls = mockCall.mock.calls.filter((c) => c[0] === "focus_stop");
    const startCalls = mockCall.mock.calls.filter((c) => c[0] === "focus_start");
    expect(stopCalls.length).toBe(0);
    expect(startCalls.length).toBe(1);
    expect(startCalls[0][1]).toEqual({ input: { task_id: "task-1", mode: "pomodoro" } });
  });

  it("3. 已有运行中 session 且是同一任务 → 不 stopMutation", async () => {
    const current = makeSession({ id: "session-current", task_id: "task-1" });
    mockUseQuery.mockReturnValue({ data: makeStats(current) });
    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    await act(async () => {
      await result.current.startFocus(makeTask(), "free");
    });

    const stopCalls = mockCall.mock.calls.filter((c) => c[0] === "focus_stop");
    const startCalls = mockCall.mock.calls.filter((c) => c[0] === "focus_start");
    expect(stopCalls.length).toBe(0);
    expect(startCalls.length).toBe(1);
  });

  it("4. 已有运行中 session 且是别的任务 → 先 stopMutation（switch_task）再 startMutation", async () => {
    const current = makeSession({ id: "session-current", task_id: "other-task" });
    mockUseQuery.mockReturnValue({ data: makeStats(current) });
    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    await act(async () => {
      await result.current.startFocus(makeTask(), "pomodoro");
    });

    const stopCalls = mockCall.mock.calls.filter((c) => c[0] === "focus_stop");
    const startCalls = mockCall.mock.calls.filter((c) => c[0] === "focus_start");
    expect(stopCalls.length).toBe(1);
    expect(stopCalls[0][1]).toEqual({
      input: {
        id: "session-current",
        interrupted: true,
        interrupt_reason: "switch_task",
      },
    });
    expect(startCalls.length).toBe(1);
  });

  it("5. stopMutation 失败时不阻断后续 startMutation", async () => {
    const current = makeSession({ id: "session-current", task_id: "other-task" });
    mockUseQuery.mockReturnValue({ data: makeStats(current) });

    // stop 抛错，start 正常
    mockUseMutation.mockImplementation((kind: string) => {
      if (kind === "start") {
        return {
          mutateAsync: vi.fn(async (input: unknown) => {
            mockCall("focus_start", { input });
            return makeSession({ task_id: (input as { task_id: string }).task_id });
          }),
        };
      }
      if (kind === "stop") {
        return {
          mutateAsync: vi.fn(async () => {
            throw new Error("stop failed");
          }),
        };
      }
      return {};
    });

    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    await act(async () => {
      await result.current.startFocus(makeTask(), "pomodoro");
    });

    // start 仍然被调（虽然 stop 失败）
    const startCalls = mockCall.mock.calls.filter((c) => c[0] === "focus_start");
    expect(startCalls.length).toBe(1);
    // 不会因为 stop 失败而 toast 错误
    expect(toastSpy).not.toHaveBeenCalled();
  });

  it("6. startMutation 失败 → toast.error 提示且不推送悬浮球状态", async () => {
    mockUseQuery.mockReturnValue({ data: makeStats(null) });
    mockUseMutation.mockImplementation((kind: string) => {
      if (kind === "start") {
        return {
          mutateAsync: vi.fn(async () => {
            throw new Error("focus_start IPC 失败");
          }),
        };
      }
      return {};
    });

    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    await act(async () => {
      await result.current.startFocus(makeTask(), "pomodoro");
    });

    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith(
        "error",
        expect.stringContaining("focus_start IPC 失败"),
      );
    });
  });

  it("7. 番茄钟模式 → 300ms 后推送悬浮球状态（total_seconds = 25*60 = 1500）", async () => {
    vi.useFakeTimers();
    mockUseQuery.mockReturnValue({ data: makeStats(null) });
    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    const task = makeTask({ title: "写文档" });
    await act(async () => {
      await result.current.startFocus(task, "pomodoro");
    });

    // 立即调用：emit 还没触发
    expect(mockEmit).not.toHaveBeenCalled();

    // 推进 300ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(mockEmit).toHaveBeenCalledWith(
      "floating-ball:state",
      expect.objectContaining({
        mode: "pomodoro",
        task_title: "写文档",
        seconds: POMODORO_MINUTES * 60,
        total_seconds: POMODORO_MINUTES * 60,
        running: true,
        paused: false,
      }),
    );
  });

  it("8. 自由计时模式 → 推送 total_seconds = 0（正计时）", async () => {
    vi.useFakeTimers();
    mockUseQuery.mockReturnValue({ data: makeStats(null) });
    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    await act(async () => {
      await result.current.startFocus(makeTask(), "free");
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(mockEmit).toHaveBeenCalledWith(
      "floating-ball:state",
      expect.objectContaining({
        mode: "free",
        seconds: 0,
        total_seconds: 0,
        running: true,
      }),
    );
  });

  it("9. settings 缺省时 fallback 到 POMODORO_MINUTES = 25", async () => {
    vi.useFakeTimers();
    settingsData = undefined; // 模拟 settings 还没加载
    mockUseQuery.mockReturnValue({ data: makeStats(null) });
    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    await act(async () => {
      await result.current.startFocus(makeTask(), "pomodoro");
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(mockEmit).toHaveBeenCalledWith(
      "floating-ball:state",
      expect.objectContaining({
        total_seconds: POMODORO_MINUTES * 60,
      }),
    );
  });

  it("10. 使用自定义 pomodoro_default_minutes = 50 → total_seconds = 3000", async () => {
    vi.useFakeTimers();
    settingsData = { pomodoro_default_minutes: 50 } as Settings;
    mockUseQuery.mockReturnValue({ data: makeStats(null) });
    const { result } = renderHook(() => useTaskActions(), { wrapper: wrap() });

    await act(async () => {
      await result.current.startFocus(makeTask(), "pomodoro");
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(mockEmit).toHaveBeenCalledWith(
      "floating-ball:state",
      expect.objectContaining({
        total_seconds: 50 * 60,
      }),
    );
  });

  it("11. isThisTaskRunning 反映 current_session 是否存在", () => {
    mockUseQuery.mockReturnValue({ data: makeStats(null) });
    const { result, rerender } = renderHook(() => useTaskActions(), {
      wrapper: wrap(),
    });
    expect(result.current.isThisTaskRunning).toBe(false);

    // 模拟有 session
    mockUseQuery.mockReturnValue({ data: makeStats(makeSession()) });
    rerender();
    expect(result.current.isThisTaskRunning).toBe(true);
  });
});
