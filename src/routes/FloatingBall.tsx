/**
 * 悬浮球窗口（Tauri 子窗口）
 *
 * - 通过 `floating-ball:state` 事件接收主窗口推送的计时状态
 * - 显示倒计时（pomodoro）/ 正计时（free）
 * - 整体高度 56px，宽度自适应，定位右下角
 * - 单击展开 / 折叠；折叠态只显示 mm:ss 与模式图标
 */
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Timer, Hourglass, X, Minus } from "lucide-react";
import type { FloatingBallState } from "@/lib/floatingBall";
import { call } from "@/lib/tauri";

export function FloatingBall() {
  const [state, setState] = useState<FloatingBallState | null>(null);
  const [expanded, setExpanded] = useState(true);
  const [tick, setTick] = useState(0);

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

  if (!state) {
    // 启动阶段：展示加载态
    return (
      <div
        className="flex h-screen w-screen items-end justify-end bg-transparent p-0"
        data-testid="floating-ball-root"
      >
        <div
          data-testid="floating-ball-loading"
          className="m-2 flex h-14 min-w-[120px] items-center justify-center rounded-full bg-card/95 px-3 text-xs text-muted-foreground shadow-lg backdrop-blur"
        >
          等待中…
        </div>
      </div>
    );
  }

  // 计算显示秒数（pomodoro=倒计时剩余，free=正计时累计）
  const baseSec = state.seconds;
  const isPomodoro = state.mode === "pomodoro";
  const displaySec = isPomodoro
    ? Math.max(0, baseSec - tick)
    : baseSec + tick;

  const hh = Math.floor(displaySec / 3600);
  const mm = Math.floor((displaySec % 3600) / 60);
  const ss = displaySec % 60;
  const fmt = hh > 0
    ? `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`
    : `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;

  const Icon = isPomodoro ? Timer : Hourglass;
  const progress = isPomodoro && state.total_seconds > 0
    ? Math.max(0, Math.min(100, ((state.total_seconds - displaySec) / state.total_seconds) * 100))
    : 100;

  async function handleStop() {
    try {
      await call("focus_stop", {
        input: {
          id: state && (state as unknown as { session_id?: string }).session_id,
          interrupted: isPomodoro ? displaySec > 0 : false,
          interrupt_reason: isPomodoro && displaySec > 0 ? "user_stop" : null,
        },
      });
    } catch {
      // ignore
    }
  }

  async function handleClose() {
    try {
      await call("floating_ball_hide");
    } catch {
      // ignore
    }
  }

  return (
    <div
      className="flex h-screen w-screen items-end justify-end bg-transparent p-0"
      data-testid="floating-ball-root"
    >
      <div
        data-testid="floating-ball"
        data-expanded={expanded}
        className={
          "m-2 select-none " +
          (expanded
            ? "flex h-20 w-72 flex-col gap-1 rounded-2xl border border-border bg-card/95 px-3 py-2 text-foreground shadow-2xl backdrop-blur"
            : "flex h-14 w-32 items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 text-foreground shadow-2xl backdrop-blur")
        }
        onClick={() => setExpanded((e) => !e)}
      >
        {/* 折叠态：图标 + 时间 */}
        {!expanded && (
          <>
            <Icon className="h-3.5 w-3.5 text-primary" />
            <span className="tabular-nums text-sm font-semibold" data-testid="floating-ball-time">
              {fmt}
            </span>
          </>
        )}

        {/* 展开态：标题 + 时间 + 控制 */}
        {expanded && (
          <>
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-1">
                <Icon className="h-3.5 w-3.5 flex-shrink-0 text-primary" />
                <span className="truncate text-[10px] font-medium text-muted-foreground">
                  {state.task_title}
                </span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void handleClose();
                }}
                className="flex h-5 w-5 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                title="隐藏"
                data-testid="floating-ball-close"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span
                className="tabular-nums text-lg font-semibold text-primary"
                data-testid="floating-ball-time"
              >
                {fmt}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void handleStop();
                }}
                className="flex h-6 items-center gap-1 rounded-md bg-destructive/90 px-2 text-[10px] font-medium text-destructive-foreground hover:bg-destructive"
                title="停止"
                data-testid="floating-ball-stop"
              >
                <Minus className="h-3 w-3" />
                停止
              </button>
            </div>
            {isPomodoro && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-primary transition-all duration-1000"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
