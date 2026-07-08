/**
 * floatingBall 助手库测试
 *
 * 覆盖：
 * - openFloatingBall：调用 call("floating_ball_show")
 * - closeFloatingBall：调用 call("floating_ball_hide")
 * - sendFloatingBallState：emit("floating-ball:state", payload)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCall = vi.fn();
const mockEmit = vi.fn();

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  emit: (...args: unknown[]) => mockEmit(...args),
}));

import {
  openFloatingBall,
  closeFloatingBall,
  sendFloatingBallState,
} from "../floatingBall";

beforeEach(() => {
  mockCall.mockReset();
  mockEmit.mockReset();
  mockCall.mockResolvedValue(undefined);
  mockEmit.mockResolvedValue(undefined);
});

describe("floatingBall", () => {
  it("openFloatingBall invokes floating_ball_show", async () => {
    await openFloatingBall();
    expect(mockCall).toHaveBeenCalledWith("floating_ball_show");
  });

  it("closeFloatingBall invokes floating_ball_hide", async () => {
    await closeFloatingBall();
    expect(mockCall).toHaveBeenCalledWith("floating_ball_hide");
  });

  it("sendFloatingBallState emits floating-ball:state event", async () => {
    await sendFloatingBallState({
      mode: "pomodoro",
      task_title: "Task",
      seconds: 1500,
      total_seconds: 1500,
      running: true,
    });
    expect(mockEmit).toHaveBeenCalledWith("floating-ball:state", {
      mode: "pomodoro",
      task_title: "Task",
      seconds: 1500,
      total_seconds: 1500,
      running: true,
    });
  });

  it("openFloatingBall swallows errors (e.g. test env without Tauri)", async () => {
    mockCall.mockRejectedValueOnce(new Error("not in Tauri"));
    await expect(openFloatingBall()).resolves.toBeUndefined();
  });
});
