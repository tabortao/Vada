/**
 * 悬浮球窗口（Tauri 子窗口，v2.1.0 重构）
 *
 * 形状：圆形（`rounded-full`，64x64）
 * 颜色：半透明浅蓝（`bg-sky-500/60`）+ 白色文字
 *
 * 交互（v2.1.0）：
 * - **双击** = 结束专注（focus_stop）+ 关闭悬浮球
 * - **按住拖动** = 移动悬浮球位置（整个球可拖，移动距离 > 5px 触发 startDragging）
 * - **右键菜单** = 暂停/恢复 + 结束专注并关闭 + 仅隐藏
 *   - v2.1.0：菜单固定在球体**左上方**展示，避开窗口右下角边界
 *   - 菜单不再因 click 触发 close handler（mousedown 时已 stopPropagation）
 * - 单击不再触发暂停（v2.0.0 取消，暂停改由右键菜单控制）
 * - 中央时间区显示倒计时/正计时
 * - 暂停时叠加 ⏸ 图标
 *
 * 数据：
 * - 通过 `floating-ball:state` 事件接收主窗口推送的计时状态
 * - mount 时主动拉取 `focus_stats` 兜底，消除事件丢失竞态
 * - 客户端每秒 tick 校准显示
 */
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Pause } from "lucide-react";
import type { FloatingBallState } from "@/lib/floatingBall";
import type { FocusStats } from "@/types/focus";
import { call } from "@/lib/tauri";
import { POMODORO_MINUTES } from "@/types/focus";

export function FloatingBall() {
  const [state, setState] = useState<FloatingBallState | null>(null);
  const [tick, setTick] = useState(0);
  const [menu, setMenu] = useState<{ open: boolean; mounted: boolean }>({
    open: false,
    mounted: false,
  });
  // ref 用于在双击判定中读取最新值（避免 stale closure）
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

  // mount 时主动拉取当前 state，消除「等待中」竞态
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stats = await call<FocusStats>("focus_stats");
        if (cancelled || !stats?.current_session || stateRef.current) return;
        const cur = stats.current_session;
        const isPomodoro = cur.mode === "pomodoro";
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- 拖动 + 双击判定（v2.2.0：修复拖动）----
  // 拖动与点击的区分：pointerdown 记录起点 + setPointerCapture 确保持续接收事件，
  // pointermove 移动 > 5px 才 startDragging；
  // pointerup 时若未拖动则视为点击，累计判定双击。
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const draggedRef = useRef(false);
  const lastClickTs = useRef(0);

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return; // 仅响应左键
    pointerStart.current = { x: e.clientX, y: e.clientY };
    draggedRef.current = false;
    // 捕获指针，确保拖动过程中持续收到 pointermove/pointerup 事件
    // v2.2.0：安全守卫 — jsdom 测试环境不支持 setPointerCapture
    const target = e.target as HTMLElement;
    if (typeof target.setPointerCapture === "function") {
      target.setPointerCapture(e.pointerId);
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!pointerStart.current || draggedRef.current) return;
    const dx = e.clientX - pointerStart.current.x;
    const dy = e.clientY - pointerStart.current.y;
    // 移动超过 5px 才进入原生拖动，避免微抖动误触发
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      draggedRef.current = true;
      void getCurrentWindow().startDragging().catch(() => {});
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    if (!pointerStart.current) return;
    // 释放指针捕获（v2.2.0：安全守卫 — jsdom 测试环境不支持）
    const target = e.target as HTMLElement;
    if (typeof target.releasePointerCapture === "function") {
      target.releasePointerCapture(e.pointerId);
    }
    const dragged = draggedRef.current;
    pointerStart.current = null;
    draggedRef.current = false;
    if (dragged) return; // 拖动了，不触发点击

    // 双击判定（300ms 内第二次点击）
    const now = Date.now();
    if (now - lastClickTs.current < 300) {
      lastClickTs.current = 0;
      void handleStop(); // 双击：结束专注 + 关闭
    } else {
      lastClickTs.current = now;
      // 单击不做任何事（v2.0.0：取消单击暂停，暂停改由右键菜单控制）
    }
  }

  /**
   * 右键菜单：暂停/恢复 + 结束专注并关闭 + 仅隐藏
   *
   * v2.1.0 修复：
   * - 菜单在球体**左上方**展开（fixed + 距离球体右侧 8px、上方 4px），
   *   避免 240x240 窗口内右下角的菜单被裁剪
   * - 使用 mounted 双阶段，避免 exit 动画期间 click 穿透到外层
   */
  function onContextMenu(e: React.MouseEvent) {
    e.preventDefault();
    setMenu({ open: true, mounted: true });
  }

  function closeMenu() {
    setMenu((m) => (m.open ? { open: false, mounted: m.mounted } : m));
  }

  /** 切换暂停状态（右键菜单触发） */
  async function handleTogglePause() {
    closeMenu();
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

  /** 双击 / 右键关闭：结束专注 + 关闭悬浮球 */
  async function handleStop() {
    closeMenu();
    const cur = stateRef.current;
    if (!cur || !cur.session_id) return;
    // v2.0.0 需求 8：传实际消费秒数，让后端精确记录 actual_minutes
    // - pomodoro：倒计时总长 - 剩余秒 = 已消费秒
    // - free：正计时已累计秒 = 已消费秒
    const durationSeconds = cur.mode === "pomodoro"
      ? Math.max(0, cur.total_seconds - cur.seconds)
      : Math.max(0, cur.seconds);
    try {
      await call("focus_stop", {
        input: {
          id: cur.session_id,
          interrupted: cur.mode === "pomodoro" ? true : false,
          interrupt_reason: "user_stop",
          duration_seconds: durationSeconds,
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

  /** 仅隐藏悬浮球（右键菜单：关闭，不结束 session） */
  async function handleHideOnly() {
    closeMenu();
    try {
      await call("floating_ball_hide");
    } catch {
      // ignore
    }
  }

  // 菜单关闭后清理 mounted（避免双 mount 累积）
  useEffect(() => {
    if (!menu.open && menu.mounted) {
      const t = setTimeout(() => {
        setMenu((m) => ({ ...m, mounted: false }));
      }, 150);
      return () => clearTimeout(t);
    }
  }, [menu.open, menu.mounted]);

  // 点击菜单外关闭菜单（用 mousedown 提前拦截，避免 click 穿透）
  useEffect(() => {
    if (!menu.open) return;
    // 关闭菜单的统一函数（无参：mousedown/blur 共用）
    const close = () => {
      closeMenu();
    };
    // mousedown：点击菜单外关闭（需要在 click 前拦截）
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("[data-testid='floating-ball-context-menu']")) {
        return;
      }
      close();
    };
    // blur：窗口失焦时关闭（如切换到其它应用）
    const onBlur: EventListener = () => {
      close();
    };
    window.addEventListener("mousedown", onMouseDown, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("blur", onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu.open]);

  if (!state) {
    return (
      <div
        className="flex h-screen w-screen items-end justify-end bg-transparent p-0"
        data-testid="floating-ball-root"
      >
        <div
          data-testid="floating-ball-loading"
          className="m-2 flex h-16 w-16 items-center justify-center rounded-full bg-sky-500/60 text-[10px] font-medium text-white shadow-2xl backdrop-blur"
        >
          等待中
        </div>
      </div>
    );
  }

  // 计算显示秒数（pomodoro=倒计时剩余，free=正计时累计）
  const baseSec = state.seconds;
  const isPomodoro = state.mode === "pomodoro";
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
      {/* 球形悬浮球：64x64 圆，半透明，整球可拖 + 双击结束 + 右键菜单 */}
      <div
        data-testid="floating-ball"
        data-paused={state.paused ? "true" : "false"}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onContextMenu={onContextMenu}
        className="relative m-2 flex h-16 w-16 select-none cursor-grab items-center justify-center rounded-full border border-sky-300/40 bg-sky-500/60 text-white shadow-2xl backdrop-blur-md transition-colors active:cursor-grabbing"
        title="双击结束 / 按住拖动移动 / 右键菜单"
      >
        {/* 进度环（仅 pomodoro 模式） */}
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

        {/* 内圈遮罩（让中间区域可读，保持半透明） */}
        <div className="absolute inset-[3px] rounded-full bg-sky-500/60" />

        {/* 时间文本 */}
        <span
          className="relative z-10 tabular-nums text-[13px] font-semibold tracking-tight text-white drop-shadow"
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

        {/* 隐藏的指示（测试用） */}
        <span data-testid="floating-ball-mode" className="hidden">
          {state.mode}
        </span>
        <span data-testid="floating-ball-state-icon" className="hidden">
          {state.paused ? "paused" : state.running ? "running" : "stopped"}
        </span>
      </div>

      {/* 右键菜单（v2.2.0：绝对定位在球体上方，完全展开，不被裁剪） */}
      {menu.mounted && (
        <div
          data-testid="floating-ball-context-menu"
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className={cn(
            "absolute bottom-full right-0 z-50 mb-2 min-w-[120px] rounded-md border border-border bg-popover p-1.5 text-xs text-popover-foreground shadow-2xl transition-opacity",
            menu.open ? "opacity-100" : "pointer-events-none opacity-0"
          )}
        >
          <button
            data-testid="floating-ball-menu-toggle-pause"
            className="block w-full rounded px-3 py-2 text-left text-xs font-medium hover:bg-accent whitespace-nowrap"
            onClick={(e) => {
              e.stopPropagation();
              void handleTogglePause();
            }}
          >
            {state.paused ? "▶ 恢复计时" : "⏸ 暂停计时"}
          </button>
          <button
            data-testid="floating-ball-menu-stop"
            className="block w-full rounded px-3 py-2 text-left text-xs font-medium hover:bg-accent whitespace-nowrap text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              void handleStop();
            }}
          >
            ⏹ 结束专注
          </button>
          <button
            data-testid="floating-ball-menu-hide"
            className="block w-full rounded px-3 py-2 text-left text-xs font-medium hover:bg-accent whitespace-nowrap"
            onClick={(e) => {
              e.stopPropagation();
              void handleHideOnly();
            }}
          >
            👁 仅隐藏
          </button>
        </div>
      )}
    </div>
  );
}

/** 简易 className 合并（不依赖外部 utils/避免循环 import） */
function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
