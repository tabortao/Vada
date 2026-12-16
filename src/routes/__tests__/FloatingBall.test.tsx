/**
 * FloatingBall 组件测试（v2.0.0）
 *
 * 覆盖：
 * - 初始无 state：显示「等待中」加载态
 * - 接收 pomodoro 状态：显示倒计时
 * - 接收 free 状态：显示正计时
 * - 双击触发 focus_stop + floating_ball_hide（v2.0.0：整球 pointer 双击结束）
 * - 单击不触发任何 IPC（v2.0.0：取消单击暂停）
 * - 右键菜单：暂停/恢复 + 结束并关闭 + 仅隐藏
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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

const mockStartDragging = vi.fn().mockResolvedValue(undefined);
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    startDragging: (...args: unknown[]) => mockStartDragging(...args),
  }),
}));

import { FloatingBall } from "../FloatingBall";

// jsdom 不支持 document 级别的 pointermove/pointerup（v2.2.1 改用全局监听）
// fireEvent.pointerDown 在球体上触发后，全局 document 监听器已注册
// fireEvent.pointerMove/Up 需要在 document 上触发才能被捕获

beforeEach(() => {
  mockCall.mockReset();
  mockCall.mockResolvedValue(undefined);
  mockStartDragging.mockReset();
  mockStartDragging.mockResolvedValue(undefined);
  listenHandler = null;
});

afterEach(() => {
  vi.useRealTimers();
});

/** 推送一个 pomodoro 运行态，便于后续交互测试 */
async function pushRunningState(opts?: { paused?: boolean; mode?: "pomodoro" | "free" }) {
  await waitFor(() => expect(listenHandler).not.toBeNull());
  await act(async () => {
    listenHandler!({
      payload: {
        session_id: "s1",
        mode: opts?.mode ?? "pomodoro",
        task_title: "Task",
        seconds: 1000,
        total_seconds: opts?.mode === "free" ? 0 : 1500,
        running: !opts?.paused,
        paused: !!opts?.paused,
      },
    });
  });
}

describe("FloatingBall", () => {
  it("shows loading state when no state received", () => {
    render(<FloatingBall />);
    expect(screen.getByTestId("floating-ball-loading")).toBeInTheDocument();
    expect(screen.getByText("等待中")).toBeInTheDocument();
  });

  it("shows pomodoro countdown when state is received", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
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
    expect(screen.getByTestId("floating-ball")).toBeInTheDocument();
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
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("10:00");
  });

  it("双击触发 focus_stop + floating_ball_hide（v2.0.0：整球 pointer 双击结束）", async () => {
    render(<FloatingBall />);
    await pushRunningState();
    expect(screen.getByTestId("floating-ball")).toBeInTheDocument();

    const ball = screen.getByTestId("floating-ball");
    // 第一次点击（pointerDown 在球上 → document 注册全局 pointerup；
    // 全局 pointerup 触发单击逻辑）
    fireEvent.pointerDown(ball, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(document, { button: 0 });
    // 同步触发第二次（间隔 < 300ms）→ 双击
    fireEvent.pointerDown(ball, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(document, { button: 0 });

    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_stop", expect.anything());
    });
    expect(mockCall).toHaveBeenCalledWith("floating_ball_hide");
  });

  it("单击不触发任何 IPC（v2.0.0：取消单击暂停）", async () => {
    render(<FloatingBall />);
    await pushRunningState();
    const ball = screen.getByTestId("floating-ball");
    fireEvent.pointerDown(ball, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerUp(document, { button: 0 });
    // 单击不应调用 focus_pause / focus_stop
    expect(mockCall).not.toHaveBeenCalledWith("focus_pause", expect.anything());
    expect(mockCall).not.toHaveBeenCalledWith("focus_stop", expect.anything());
  });

  it("按住移动 > 5px 触发 startDragging（整球可拖）", async () => {
    render(<FloatingBall />);
    await pushRunningState();
    const ball = screen.getByTestId("floating-ball");
    fireEvent.pointerDown(ball, { button: 0, clientX: 0, clientY: 0 });
    // v2.2.1：全局 document 监听 pointermove
    fireEvent.pointerMove(document, { clientX: 20, clientY: 0 });
    expect(mockStartDragging).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(document);
    // 拖动后不触发双击/单击
    expect(mockCall).not.toHaveBeenCalledWith("focus_stop", expect.anything());
  });

  it("右键菜单显示，点击「暂停」调用 focus_pause", async () => {
    render(<FloatingBall />);
    await pushRunningState();
    const ball = screen.getByTestId("floating-ball");
    // v2.2.2：右键菜单通过 pointerDown(button=2) 触发
    fireEvent.pointerDown(ball, { button: 2 });
    expect(screen.getByTestId("floating-ball-context-menu")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("floating-ball-menu-toggle-pause"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_pause", { id: "s1" });
    });
  });

  it("右键菜单「结束并关闭」调用 focus_stop + floating_ball_hide", async () => {
    render(<FloatingBall />);
    await pushRunningState();
    fireEvent.pointerDown(screen.getByTestId("floating-ball"), { button: 2 });
    fireEvent.click(screen.getByTestId("floating-ball-menu-stop"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_stop", expect.anything());
    });
    expect(mockCall).toHaveBeenCalledWith("floating_ball_hide");
  });

  /**
   * v2.37.0 回归：透明窗口点击穿透靠后端轮询 + `set_ignore_cursor_events` 实现，
   * 前端只负责在菜单开合时同步 `floating_ball_set_menu_open`（菜单展开时整窗可交互）。
   */
  it("v2.37.0：右键菜单开合同步 floating_ball_set_menu_open", async () => {
    render(<FloatingBall />);
    await pushRunningState();

    fireEvent.pointerDown(screen.getByTestId("floating-ball"), { button: 2 });
    expect(mockCall).toHaveBeenCalledWith("floating_ball_set_menu_open", { open: true });

    fireEvent.click(screen.getByTestId("floating-ball-menu-stop"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("floating_ball_set_menu_open", { open: false });
    });
  });

  it("暂停态右键菜单显示「恢复」，点击调用 focus_resume", async () => {
    render(<FloatingBall />);
    await pushRunningState({ paused: true });
    fireEvent.pointerDown(screen.getByTestId("floating-ball"), { button: 2 });
    expect(screen.getByTestId("floating-ball-menu-toggle-pause")).toHaveTextContent("恢复");
    fireEvent.click(screen.getByTestId("floating-ball-menu-toggle-pause"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_resume", { id: "s1" });
    });
  });

  // v2.28.4：暂停时冻结当前显示值到 state.seconds，恢复后从该值继续
  // 回归测试——第一轮修复 setTick(0) 导致 displaySec 回跳到初始值：
  //   pomodoro 从 25:00 重新倒 / free 从 00:00 重新计
  it("v2.28.4：暂停冻结当前显示值，恢复后继续（pomodoro 不回跳 25:00）", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    // 推送 pomodoro 运行态：seconds=1500（25:00）
    await act(async () => {
      listenHandler!({
        payload: {
          session_id: "s1",
          mode: "pomodoro",
          task_title: "Task",
          seconds: 1500,
          total_seconds: 1500,
          running: true,
          paused: false,
        },
      });
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("25:00");

    // 等 1.1 秒让 tick 增到 1 → 显示 24:59（1500-1=1499）
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1100));
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("24:59");

    // 暂停
    fireEvent.pointerDown(screen.getByTestId("floating-ball"), { button: 2 });
    fireEvent.click(screen.getByTestId("floating-ball-menu-toggle-pause"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_pause", { id: "s1" });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // 暂停后应冻结在 24:59，而非回跳到 25:00（第一轮 bug 的现象）
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("24:59");

    // 再等 1 秒确认 tick 已停止（仍为 24:59）
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1100));
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("24:59");

    // 恢复
    fireEvent.pointerDown(screen.getByTestId("floating-ball"), { button: 2 });
    fireEvent.click(screen.getByTestId("floating-ball-menu-toggle-pause"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_resume", { id: "s1" });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // 恢复后从 24:59 继续倒计时，而非从 25:00 重新开始
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("24:59");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1100));
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("24:58");
  });

  it("v2.28.4：暂停冻结当前显示值，恢复后继续（free 不回跳 00:00）", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    // 推送 free 运行态：seconds=0（00:00）
    await act(async () => {
      listenHandler!({
        payload: {
          session_id: "s1",
          mode: "free",
          task_title: "Task",
          seconds: 0,
          total_seconds: 0,
          running: true,
          paused: false,
        },
      });
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("00:00");

    // 等 1.1 秒让 tick 增到 1 → 显示 00:01（0+1=1）
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1100));
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("00:01");

    // 暂停
    fireEvent.pointerDown(screen.getByTestId("floating-ball"), { button: 2 });
    fireEvent.click(screen.getByTestId("floating-ball-menu-toggle-pause"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_pause", { id: "s1" });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // 暂停后应冻结在 00:01，而非回跳到 00:00（第一轮 bug 的现象）
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("00:01");

    // 恢复
    fireEvent.pointerDown(screen.getByTestId("floating-ball"), { button: 2 });
    fireEvent.click(screen.getByTestId("floating-ball-menu-toggle-pause"));
    await waitFor(() => {
      expect(mockCall).toHaveBeenCalledWith("focus_resume", { id: "s1" });
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // 恢复后从 00:01 继续正计时，而非从 00:00 重新开始
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("00:01");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1100));
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("00:02");
  });

  it("切换 session_id 时重置 tick，避免新 session 接着旧时间显示（v2.2.7）", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());

    // 旧 session：100 秒，运行中；等待 1.1 秒让 tick 增加
    act(() => {
      listenHandler!({
        payload: {
          session_id: "s1",
          mode: "free",
          task_title: "旧任务",
          seconds: 100,
          total_seconds: 0,
          running: true,
          paused: false,
        },
      });
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("01:40");

    await act(async () => {
      await new Promise((r) => setTimeout(r, 1100));
    });
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("01:41");

    // 推送新 session（seconds=0，session_id 不同）
    act(() => {
      listenHandler!({
        payload: {
          session_id: "s2",
          mode: "free",
          task_title: "新任务",
          seconds: 0,
          total_seconds: 0,
          running: true,
          paused: false,
        },
      });
    });

    // 新 session 应立即从 0 开始，而不是继承 01:41
    expect(screen.getByTestId("floating-ball-time")).toHaveTextContent("00:00");
  });

  // v2.25.1 / T-3088：长任务名 → 完全用球体原生 title，删除自定义 tooltip 元素
  // 用户原话："悬浮球显示的'双击结束/按住拖动移动/右键菜单'就可以不受窗口大小限制，
  //           显示在最上方，鼠标指向悬浮球的任务标题显示，是不是可以借鉴它呢。"
  // 关键洞察：浏览器原生 title 属性完全不受 240x240 悬浮窗窗口限制（之前的 max-w +
  //           truncate 自定义 div 仍会撑出窗口 → 滚动条）
  it("长任务名 → 球体原生 title 包含完整任务名 + 操作提示（不被窗口截断）", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    const longTitle = "编写完整项目开发周报并提交给项目经理审阅";
    await act(async () => {
      listenHandler!({
        payload: {
          session_id: "s1",
          mode: "pomodoro",
          task_title: longTitle,
          seconds: 1500,
          total_seconds: 1500,
          running: true,
          paused: false,
        },
      });
    });

    // 球体本身的 title 包含完整任务名 + 操作提示
    const ball = screen.getByTestId("floating-ball");
    const title = ball.getAttribute("title");
    expect(title).toBe(`正在计时：${longTitle}\n双击结束 / 按住拖动移动 / 右键菜单`);

    // 不再渲染自定义 tooltip 元素（避免撑出 240x240 窗口）
    expect(screen.queryByTestId("floating-ball-task-title")).not.toBeInTheDocument();
  });

  it("极长任务名（200+ 字符）→ 球体原生 title 仍完整保留", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    // 故意拼一个 200+ 字符的超长任务名
    const superLongTitle = "A".repeat(200);
    await act(async () => {
      listenHandler!({
        payload: {
          session_id: "s1",
          mode: "pomodoro",
          task_title: superLongTitle,
          seconds: 1500,
          total_seconds: 1500,
          running: true,
          paused: false,
        },
      });
    });

    const ball = screen.getByTestId("floating-ball");
    const title = ball.getAttribute("title");
    // 原生 title 不截断、完整保留
    expect(title).toBe(`正在计时：${superLongTitle}\n双击结束 / 按住拖动移动 / 右键菜单`);
    expect(title!.length).toBeGreaterThan(200);
  });

  it("任务名为空 → 球体原生 title 仅显示操作提示", async () => {
    render(<FloatingBall />);
    await waitFor(() => expect(listenHandler).not.toBeNull());
    await act(async () => {
      listenHandler!({
        payload: {
          session_id: "s1",
          mode: "pomodoro",
          task_title: "",
          seconds: 1500,
          total_seconds: 1500,
          running: true,
          paused: false,
        },
      });
    });

    const ball = screen.getByTestId("floating-ball");
    expect(ball.getAttribute("title")).toBe("双击结束 / 按住拖动移动 / 右键菜单");
    expect(screen.queryByTestId("floating-ball-task-title")).not.toBeInTheDocument();
  });
});
