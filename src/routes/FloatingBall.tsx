/**
 * 悬浮球窗口（Tauri 子窗口，v1.5.0 球形重构）
 *
 * 形状：**圆形**（`rounded-full`，等高 = 等宽 = 64px）
 * 颜色：浅蓝色（`bg-sky-500/95`）+ `text-white` 文字
 *
 * 交互（v1.5.0）：
 * - **单击** = 暂停 / 恢复（toggle），250ms 内没有第二次点击才执行
 * - **双击** = 结束专注（focus_stop）+ 关闭悬浮球
 * - 中央时间区显示倒计时/正计时（mm:ss / hh:mm:ss）
 * - 暂停时叠加一个 ⏸ 图标覆盖
 * - 右上角 × = 仅关闭悬浮球（不结束 session）
 *
 * 数据：
 * - 通过 `floating-ball:state` 事件接收主窗口推送的计时状态
 * - 客户端每秒 tick 校准显示（避免每 1s 推送的网络抖动）
 */
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { X, Pause, Grip } from "lucide-react";
import type { FloatingBallState } from "@/lib/floatingBall";
import type { FocusStats } from "@/types/focus";
import { call } from "@/lib/tauri";
import { POMODORO_MINUTES } from "@/types/focus";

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

  // 【关键修复】mount 时主动拉取当前 state，消除「等待中」竞态：
  // 主窗口 emit 可能早于子窗口 listen 注册，导致第一条事件丢失；
  // 通过 invoke("focus_stats") 主动拉取当前运行中 session，确保悬浮球
  // 即使在事件丢失的情况下也能立刻显示正确状态。
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stats = await call<FocusStats>("focus_stats");
        if (cancelled || !stats?.current_session || stateRef.current) return;
        const cur = stats.current_session;
        const isPomodoro = cur.mode === "pomodoro";
        // 计算已跑秒数（与 FocusLauncher 一致）
        const startedMs = new Date(cur.started_at).getTime();
        const pausedTotal = cur.paused_total_seconds ?? 0;
        const isPaused = !!cur.paused_at;
        const frozenAt = isPaused && cur.paused_at
          ? new Date(cur.paused_at).getTime()
          : Date.now();
        const elapsedSec = Number.isFinite(startedMs) && startedMs > 0
          ? Math.max(0, Math.floor((frozenAt - startedMs) / 1000) - pausedTotal)
          : 0;
        const totalSec = isPomodoro ? (POMODORO_MINUTES * 60) : 0;
        const displaySec = isPomodoro ? Math.max(0, totalSec - elapsedSec) : elapsedSec;
        setState({
          mode: isPomodoro ? "pomodoro" : "free",
          task_title: "",
          seconds: displaySec,
          total_seconds: totalSec,
          running: !isPaused,
          paused: isPaused,
          session_id: cur.id,
        });
      } catch {
        // 非 Tauri 环境忽略
      }
    })();
    return () => {
      cancelled = true;
    };
    // 仅在 mount 时执行一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          className="m-2 flex h-16 w-16 items-center justify-center rounded-full bg-sky-500/95 text-[10px] font-medium text-white shadow-2xl backdrop-blur"
        >
          等待中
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

  // 进度环：pomodoro 才显示
  const progress =
    isPomodoro && state.total_seconds > 0
      ? Math.max(
          0,
          Math.min(100, ((state.total_seconds - displaySec) / state.total_seconds) * 100)
        )
      : 0;

  return (
    <div
      className="flex h-screen w-screen items-end justify-end bg-transparent p-0"
      data-testid="floating-ball-root"
    >
      {/* 球形悬浮球：64x64 圆 */}
      <div
        data-testid="floating-ball"
        data-paused={state.paused ? "true" : "false"}
        onClick={handleClick}
        className="relative m-2 flex h-16 w-16 select-none cursor-pointer items-center justify-center rounded-full border border-sky-300/50 bg-sky-500/95 text-white shadow-2xl backdrop-blur transition-colors hover:bg-sky-500"
        title="单击暂停 / 双击结束 / 拖动移动位置"
      >
        {/* 进度环（仅 pomodoro 模式）：用 conic-gradient 渲染 */}
        {isPomodoro && (
          <div
            aria-hidden
            data-testid="floating-ball-progress"
            className="absolute inset-0 rounded-full"
            style={{
              background: `conic-gradient(rgba(255,255,255,0.55) ${progress}%, transparent ${progress}%)`,
            }}
          />
        )}

        {/* 内圈遮罩（让中间区域可读） */}
        <div className="absolute inset-[3px] rounded-full bg-sky-500/95" />

        {/* 时间文本 */}
        <span
          className="relative z-10 tabular-nums text-[13px] font-semibold tracking-tight text-white"
          data-testid="floating-ball-time"
        >
          {fmt}
        </span>

        {/* 暂停指示 */}
        {state.paused && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center rounded-full bg-sky-700/40"
            data-testid="floating-ball-pause-overlay"
          >
            <Pause className="h-5 w-5 text-white" data-testid="floating-ball-pause-icon" />
          </div>
        )}

        {/* 拖动把手：左键长按拖动可移动悬浮球位置（不触发点击暂停） */}
        <div
          onMouseDown={(e) => {
            // 仅响应鼠标左键 且 阻止冒泡到 onClick（避免触发暂停）
            if (e.button !== 0) return;
            e.stopPropagation();
            void getCurrentWindow().startDragging().catch(() => {});
          }}
          className="absolute -bottom-1 -left-1 z-30 flex h-5 w-5 cursor-grab items-center justify-center rounded-full border border-sky-300 bg-sky-700 text-white shadow hover:bg-sky-800 active:cursor-grabbing"
          title="拖动移动悬浮球位置"
          data-testid="floating-ball-drag-handle"
        >
          <Grip className="h-3 w-3" />
        </div>

        {/* 关闭按钮（球内右上角，绝对定位，不冒泡） */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            void handleClose();
          }}
          className="absolute -right-1 -top-1 z-30 flex h-5 w-5 items-center justify-center rounded-full border border-sky-300 bg-sky-700 text-white shadow hover:bg-sky-800"
          title="隐藏悬浮球（不结束专注）"
          data-testid="floating-ball-close"
        >
          <X className="h-3 w-3" />
        </button>

        {/* 隐藏的指示（测试用） */}
        <span data-testid="floating-ball-mode" className="hidden">
          {state.mode}
        </span>
        <span data-testid="floating-ball-state-icon" className="hidden">
          {state.paused ? "paused" : state.running ? "running" : "stopped"}
        </span>
      </div>
    </div>
  );
}
