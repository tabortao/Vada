/**
 * FloatingBall 组件测试
 *
 * 覆盖：
 * - 初始无 state：显示「等待中…」加载态
 * - 接收 pomodoro 状态：显示倒计时
 * - 接收 free 状态：显示正计时
 * - 点击「停止」调用 focus_stop IPC
 * - 点击「关闭」调用 floating_ball_hide
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

const mockCall = vi.fn();
let listenHandler: ((e: { payload: unknown }) => void) | null = null;

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: (_event: string, handler: (e: { payload: unknown }) => void) => {
    listenHandler = handler;
    return Promise.resolve(() => {
      listenHandler = null;
    });
  },
}));

import { FloatingBall } from "../FloatingBall";

beforeEach(() => {
  mockCall.mockReset();
  mockCall.mockResolvedValue(undefined);
  listenHandler = null;
});

describe("FloatingBall", () => {
  it("shows loading state when no state received", () => {
    render(<FloatingBall />);
    expect(screen.getByTestId("floating-ball-loading")).toBeInTheDocument();
    expect(screen.getByText("等待中…")).toBeInTheDocument();
  });

  it("shows pomodoro countdown when state is received", async () => {
    render(<FloatingBall />);
    // 等待 listen 注册
    await waitFor(() => expect(listenHandler).not.toBeNull());
    // 触发状态推送
    await act(async () => {
      listenHandler!({
        payload: {
          mode: "pomodoro",
          task_title: "写周报",
          seconds: 1500,
          total_seconds: 1500,
          running: true,
        },
      });
    });
    // 等待 re-render
    expect(screen.getByTestId("floating-ball")).toBeInTheDocument();
    expect(screen.getByText("写周报")).toBeInTheDocument();
  });

  it("shows free timer when state mode is free", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    await act(async () => {
      listenHandler!({
        payload: {
          mode: "free",
          task_title: "写代码",
          seconds: 600,
          total_seconds: 0,
          running: true,
        },
      });
    });
    expect(screen.getByText("写代码")).toBeInTheDocument();
  });

  it("clicking stop button calls focus_stop IPC", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    await act(async () => {
      listenHandler!({
        payload: {
          mode: "pomodoro",
          task_title: "Task",
          seconds: 1000,
          total_seconds: 1500,
          running: true,
        },
      });
    });
    expect(screen.getByTestId("floating-ball-stop")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("floating-ball-stop"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_stop", expect.anything());
    });
  });

  it("clicking close button calls floating_ball_hide", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    await act(async () => {
      listenHandler!({
        payload: {
          mode: "free",
          task_title: "Task",
          seconds: 60,
          total_seconds: 0,
          running: true,
        },
      });
    });
    expect(screen.getByTestId("floating-ball-close")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("floating-ball-close"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("floating_ball_hide");
    });
  });
});
