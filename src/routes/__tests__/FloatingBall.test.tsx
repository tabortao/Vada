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
    expect(screen.getByText("等待中")).toBeInTheDocument();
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
    // v1.5.0 球形 UI：时间倒计时显示
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("25:00");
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
    // v1.5.0 球形 UI：时间正计时显示
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("10:00");
  });

  it("双击整体触发 focus_stop IPC（v1.5.0：停止按钮已移除，改为双击结束）", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    await act(async () => {
      listenHandler!({
        payload: {
          session_id: "s1",
          mode: "pomodoro",
          task_title: "Task",
          seconds: 1000,
          total_seconds: 1500,
          running: true,
          paused: false,
        },
      });
    });
    expect(screen.getByTestId("floating-ball")).toBeInTheDocument();
    // 第一次 click：会启动 250ms 延迟定时器
    fireEvent.click(screen.getByTestId("floating-ball"));
    // 250ms 内的第二次 click：判定为双击
    await act(async () => {
      fireEvent.click(screen.getByTestId("floating-ball"));
    });
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_stop", expect.anything());
    });
    expect(mockCall).toHaveBeenCalledWith("floating_ball_hide");
  });

  it("单击整体触发 focus_pause IPC（v1.5.0：单击暂停 / 恢复）", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    await act(async () => {
      listenHandler!({
        payload: {
          session_id: "s1",
          mode: "pomodoro",
          task_title: "Task",
          seconds: 1000,
          total_seconds: 1500,
          running: true,
          paused: false,
        },
      });
    });
    fireEvent.click(screen.getByTestId("floating-ball"));
    // 等过 250ms 延迟
    await waitFor(
      () => {
        expect(mockCall).toHaveBeenCalledWith("focus_pause", expect.anything());
      },
      { timeout: 500 }
    );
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
