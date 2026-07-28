/**
 * floatingBall 助手库测试
 *
 * 覆盖：
 * - openFloatingBall：调用 call("floating_ball_show")
 * - closeFloatingBall：调用 call("floating_ball_hide")
 * - sendFloatingBallState：emit("floating-ball:state", payload)
 * - buildBallTitle（v2.25.1 / T-3088）：拼接任务名 + 操作提示到原生 title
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
  buildBallTitle,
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

  it("openFloatingBall throws on error (v2.2.4: 不再静默吞掉)", async () => {
    mockCall.mockRejectedValueOnce(new Error("not in Tauri"));
    await expect(openFloatingBall()).rejects.toThrow("not in Tauri");
  });
});

// v2.25.1 / T-3088：buildBallTitle 纯函数测试
// 用户原话："悬浮球显示的'双击结束/按住拖动移动/右键菜单'就可以不受窗口大小限制，
//          显示在最上方，鼠标指向悬浮球的任务标题显示，是不是可以借鉴它呢。"
// 关键洞察：浏览器原生 title 完全不受 240x240 悬浮窗窗口限制（之前的 max-w + truncate
//          自定义 div 仍会撑出窗口 → 滚动条）
describe("buildBallTitle - 拼接悬浮球原生 title（v2.25.1 / T-3088）", () => {
  it("任务名非空 → 返回「正在计时：xxx\\n操作提示」", () => {
    expect(buildBallTitle("买菜")).toBe(
      "正在计时：买菜\n双击结束 / 按住拖动移动 / 右键菜单",
    );
  });

  it("长任务名（>10 中文字符）→ 完整保留不被截断", () => {
    const longTitle = "编写完整项目开发周报并提交给项目经理审阅";
    const result = buildBallTitle(longTitle);
    expect(result).toBe(`正在计时：${longTitle}\n双击结束 / 按住拖动移动 / 右键菜单`);
    expect(result.length).toBeGreaterThan(longTitle.length);
  });

  it("极长任务名（500 字符）→ 原生 title 仍完整保留", () => {
    const superLong = "A".repeat(500);
    const result = buildBallTitle(superLong);
    expect(result).toContain(superLong);
    expect(result.length).toBe(500 + "正在计时：\n双击结束 / 按住拖动移动 / 右键菜单".length);
  });

  it("任务名为空字符串 → 仅显示操作提示", () => {
    expect(buildBallTitle("")).toBe("双击结束 / 按住拖动移动 / 右键菜单");
  });

  it("任务名仅空白字符 → 视为空，仅显示操作提示", () => {
    expect(buildBallTitle("   ")).toBe("双击结束 / 按住拖动移动 / 右键菜单");
    expect(buildBallTitle("\t\n")).toBe("双击结束 / 按住拖动移动 / 右键菜单");
  });

  it("任务名为 null → 仅显示操作提示（防御性）", () => {
    expect(buildBallTitle(null)).toBe("双击结束 / 按住拖动移动 / 右键菜单");
  });

  it("任务名为 undefined → 仅显示操作提示（防御性）", () => {
    expect(buildBallTitle(undefined)).toBe("双击结束 / 按住拖动移动 / 右键菜单");
  });

  it("任务名两端有空白 → 拼接前 trim（避免多余空格）", () => {
    expect(buildBallTitle("  买菜  ")).toBe(
      "正在计时：买菜\n双击结束 / 按住拖动移动 / 右键菜单",
    );
  });

  it("纯函数性：相同输入 → 相同输出", () => {
    const a = buildBallTitle("买菜");
    const b = buildBallTitle("买菜");
    expect(a).toBe(b);
  });

  it("特殊字符（emoji / 换行）→ 原样保留", () => {
    const result = buildBallTitle("买菜🥬 做饭🍳");
    expect(result).toBe(
      "正在计时：买菜🥬 做饭🍳\n双击结束 / 按住拖动移动 / 右键菜单",
    );
  });
});
