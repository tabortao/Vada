/**
 * 悬浮球窗口（Tauri 子窗口，v1.5.0 重构）
 *
 * 颜色：浅蓝色（`bg-sky-500/95`）+ `text-white` 文字
 *
 * 交互（v1.5.0）：
 * - **单击** = 暂停 / 恢复（toggle）
 * - **双击** = 结束专注（focus_stop）+ 关闭悬浮球
 * - 右上角 × = 仅关闭悬浮球（不结束 session）
 * - 折叠态只显示图标 + mm:ss；展开态显示任务标题 + 时间 + 提示
 *
 * 数据：
 * - 通过 `floating-ball:state` 事件接收主窗口推送的计时状态
 * - 客户端每秒 tick 校准显示（避免每 1s 推送的网络抖动）
 */
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Timer, Hourglass, X, Pause, Play } from "lucide-react";
import type { FloatingBallState } from "@/lib/floatingBall";
import { call } from "@/lib/tauri";

export function FloatingBall() {
  const [state, setState] = useState<FloatingBallState | null>(null);
  const [tick, setTick] = useState(0);
  // ref 用于在单 / 双击判定中读取最新值（避免 stale closure）
  const stateRef = useRef<FloatingBallState | null>(null);
  stateRef.current = state;

  // 让 body 背景透明（让 Tauri 透明 webview 透出来）
  useEffect(() => {
    document.body.classList.add("floating-ball-window");
    return () => {
      document.body.classList.remove("floating-ball-window");
    };
  }, []);

  // 接收主窗口推送的状态
  useEffect(() => {
    const unlisten = listen<FloatingBallState>("floating-ball:state", (e) => {
      setState(e.payload);
    });
    return () => {
      void unlisten.then((u) => u());
    };
  }, []);

  // 客户端 tick 校准显示（每秒重算一次，避免每 1s 推送的网络抖动）
  useEffect(() => {
    if (!state?.running) return;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [state?.running]);

  // 单击 / 双击判定
  // 用一个 250ms 窗口延迟处理单击：若 250ms 内有第二次 click 触发则视为双击
  const clickTimer = useRef<number | null>(null);
  const lastClickTs = useRef(0);

  async function handleClick() {
    const cur = stateRef.current;
    if (!cur) return;
    const now = Date.now();
    // 250ms 内的连续点击合并为双击
    if (now - lastClickTs.current < 250) {
      if (clickTimer.current !== null) {
        window.clearTimeout(clickTimer.current);
        clickTimer.current = null;
      }
      lastClickTs.current = 0;
      // 双击：结束专注 + 关闭悬浮球
      void handleStop();
      return;
    }
    lastClickTs.current = now;
    // 延迟执行单击逻辑，给双击留窗口
    clickTimer.current = window.setTimeout(() => {
      clickTimer.current = null;
      void handleTogglePause();
    }, 250);
  }

  /** 单击：暂停 / 恢复（toggle） */
  async function handleTogglePause() {
    const cur = stateRef.current;
    if (!cur || !cur.session_id) return;
    try {
      if (cur.paused) {
        await call("focus_resume", { id: cur.session_id });
      } else {
        await call("focus_pause", { id: cur.session_id });
      }
    } catch {
      // ignore
    }
  }

  /** 双击：结束专注 + 关闭悬浮球 */
  async function handleStop() {
    const cur = stateRef.current;
    if (!cur || !cur.session_id) return;
    try {
      await call("focus_stop", {
        input: {
          id: cur.session_id,
          interrupted: cur.mode === "pomodoro" ? true : false,
          interrupt_reason: "user_stop",
        },
      });
    } catch {
      // ignore
    }
    try {
      await call("floating_ball_hide");
    } catch {
      // ignore
    }
  }

  /** 仅关闭悬浮球（不结束 session） */
  async function handleClose() {
    try {
      await call("floating_ball_hide");
    } catch {
      // ignore
    }
  }

  if (!state) {
    return (
      <div
        className="flex h-screen w-screen items-end justify-end bg-transparent p-0"
        data-testid="floating-ball-root"
      >
        <div
          data-testid="floating-ball-loading"
          className="m-2 flex h-14 min-w-[120px] items-center justify-center rounded-full bg-sky-500/95 px-3 text-xs text-white shadow-lg backdrop-blur"
        >
          等待中…
        </div>
      </div>
    );
  }

  // 计算显示秒数（pomodoro=倒计时剩余，free=正计时累计）
  const baseSec = state.seconds;
  const isPomodoro = state.mode === "pomodoro";
  // 暂停时不递增 tick
  const displaySec = !state.running
    ? baseSec
    : isPomodoro
    ? Math.max(0, baseSec - tick)
    : baseSec + tick;

  const hh = Math.floor(displaySec / 3600);
  const mm = Math.floor((displaySec % 3600) / 60);
  const ss = displaySec % 60;
  const fmt =
    hh > 0
      ? `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`
      : `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;

  const Icon = isPomodoro ? Timer : Hourglass;
  const PausedIcon = state.paused ? Play : Pause;
  const progress =
    isPomodoro && state.total_seconds > 0
      ? Math.max(
          0,
          Math.min(100, ((state.total_seconds - displaySec) / state.total_seconds) * 100)
        )
      : 100;

  return (
    <div
      className="flex h-screen w-screen items-end justify-end bg-transparent p-0"
      data-testid="floating-ball-root"
    >
      <div
        data-testid="floating-ball"
        data-paused={state.paused ? "true" : "false"}
        onClick={handleClick}
        className="m-2 flex h-16 w-60 select-none cursor-pointer flex-col gap-1 rounded-2xl border border-sky-300/50 bg-sky-500/95 px-3 py-1.5 text-white shadow-2xl backdrop-blur transition-colors hover:bg-sky-500"
        title="单击暂停 / 双击结束"
      >
        {/* 第一行：图标 + 任务标题 + 关闭按钮 */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <Icon className="h-3.5 w-3.5 flex-shrink-0 text-white" />
            <span className="truncate text-[10px] font-medium text-sky-50">
              {state.task_title}
            </span>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              void handleClose();
            }}
            className="flex h-5 w-5 items-center justify-center rounded-md text-sky-50 hover:bg-sky-400/60 hover:text-white"
            title="隐藏悬浮球（不结束专注）"
            data-testid="floating-ball-close"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        {/* 第二行：时间 + 暂停/播放小指示 */}
        <div className="flex items-center justify-between gap-2">
          <span
            className="tabular-nums text-xl font-semibold text-white"
            data-testid="floating-ball-time"
          >
            {fmt}
          </span>
          {state.paused && (
            <span
              className="flex items-center gap-0.5 text-[9px] text-sky-50"
              data-testid="floating-ball-paused-badge"
            >
              <Pause className="h-2.5 w-2.5" />
              已暂停
            </span>
          )}
        </div>

        {/* 进度条（仅 pomodoro） */}
        {isPomodoro && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-sky-300/40">
            <div
              className="h-full bg-white transition-all duration-1000"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {/* 隐藏的指示（测试用） */}
        <span data-testid="floating-ball-mode" className="hidden">
          {state.mode}
        </span>
        <span data-testid="floating-ball-state-icon" className="hidden">
          {state.paused ? "paused" : state.running ? "running" : "stopped"}
        </span>
        <span data-testid="floating-ball-paused-icon" className="hidden">
          {state.paused ? PausedIcon.name : ""}
        </span>
      </div>
    </div>
  );
}
