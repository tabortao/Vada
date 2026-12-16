/**
 * 悬浮球窗口（Tauri 子窗口，v2.1.0 重构）
 *
 * 形状：圆形（`rounded-full`，64x64）
 * 颜色：半透明浅蓝（`bg-sky-500/50`）+ 白色文字
 * 布局（v2.37.0）：窗口默认与球体等大（64x64），球体位于窗口左上角；
 *                右键菜单展开时窗口临时扩大到 240x240，关闭后缩回，
 *                透明区域不再拦截球体周围的鼠标点击。
 *
 * 交互（v2.1.0）：
 * - **双击** = 结束专注（focus_stop）+ 关闭悬浮球
 * - **按住拖动** = 移动悬浮球位置（整个球可拖，移动距离 > 5px 触发 startDragging）
 * - **右键菜单** = 暂停/恢复 + 结束专注并关闭
 *   - v2.2.7：菜单在球体右侧展开，随球体移动到屏幕边缘也不被裁剪
 *   - 菜单不再因 click 触发 close handler（mousedown 时已 stopPropagation）
 * - 单击不再触发暂停（v2.0.0 取消，暂停改由右键菜单控制）
 * - 中央时间区显示倒计时/正计时
 * - 暂停时叠加 ⏸ 图标
 *
 * 数据：
 * - 通过 `floating-ball:state` 事件接收主窗口推送的计时状态
 * - mount 时主动拉取 `focus_stats` 兜底，消除事件丢失竞态
 * - 客户端每秒 tick 校准显示
 * - v2.2.7：切换 session_id 时重置 tick，避免新 session 接着旧 tick 显示
 */
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Pause } from "lucide-react";
import {
  buildBallTitle,
  type FloatingBallState,
} from "@/lib/floatingBall";
import type { FocusStats } from "@/types/focus";
import { call } from "@/lib/tauri";
import { POMODORO_MINUTES } from "@/types/focus";

/**
 * v2.37.0：透明窗口点击穿透
 *
 * 窗口 240x240 但球体只有 64x64，透明区域原本会拦截桌面点击。
 * 后端（`commands/floating_ball.rs`）轮询鼠标位置并动态
 * `set_ignore_cursor_events`：只有球体（或展开的菜单）区域可交互。
 * 前端只负责在菜单开合时通过 `floating_ball_set_menu_open` 同步状态。
 *
 * 这段注释本身就是约定：窗口尺寸不变，也不要再加"扩大窗口"的逻辑。
 */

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

  // 让 html/body/root 背景透明（让 Tauri 透明 webview 透出来）
  useEffect(() => {
    document.documentElement.classList.add("floating-ball-window");
    document.body.classList.add("floating-ball-window");
    return () => {
      document.documentElement.classList.remove("floating-ball-window");
      document.body.classList.remove("floating-ball-window");
    };
  }, []);

  // 接收主窗口推送的状态
  useEffect(() => {
    const unlisten = listen<FloatingBallState>("floating-ball:state", (e) => {
      // v2.2.7：切换 session 时重置 tick，避免新 session 接着旧 session 的 tick 显示
      setState((prev) => {
        if (prev && prev.session_id && prev.session_id !== e.payload.session_id) {
          setTick(0);
        }
        return e.payload;
      });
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

  // v2.2.8：番茄钟倒计时归零 → 自动结束 + 关闭悬浮球。
  // 仅当悬浮球子窗口独立存在时生效（主窗口可见时由 PomodoroTimer 主导）。
  // 实际显示值 = state.seconds（主窗推送的 base） - tick（本地每秒累加），两者任一变化都需重判。
  const pomodoroAutoClosedRef = useRef(false);
  useEffect(() => {
    if (!state || state.mode !== "pomodoro") {
      pomodoroAutoClosedRef.current = false;
      return;
    }
    const displaySec = state.running
      ? Math.max(0, state.seconds - tick)
      : state.seconds;
    if (displaySec > 0 || pomodoroAutoClosedRef.current) return;
    pomodoroAutoClosedRef.current = true;
    void handleStop();
  }, [state?.seconds, state?.mode, state?.running, tick]);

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

  // ---- 拖动 + 双击判定（v2.2.1：全局监听方案）----
  // v2.2.1 修复：去掉 setPointerCapture（Tauri webview 中不可靠），
  // 改用 pointerdown 时注册 document 级别 pointermove/pointerup 监听，
  // 确保即使鼠标移出球体也能持续接收事件。
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const draggedRef = useRef(false);
  const lastClickTs = useRef(0);
  // v2.37.0：菜单是否展开（避免重复 IPC / updater 副作用）
  const menuOpenRef = useRef(false);

  /**
   * 打开右键菜单（v2.37.0）
   *
   * 同步通知后端「菜单已展开」→ 整个 240x240 窗口可交互（不再是只有球体区域）。
   */
  function openMenu() {
    if (menuOpenRef.current) return;
    menuOpenRef.current = true;
    void call("floating_ball_set_menu_open", { open: true }).catch(() => {});
    setMenu({ open: true, mounted: true });
  }

  function onPointerDown(e: React.PointerEvent) {
    // v2.2.2：右键（button=2）直接打开菜单，不依赖 contextmenu 事件（Tauri webview 中不可靠）
    if (e.button === 2) {
      e.preventDefault();
      openMenu();
      return;
    }
    if (e.button !== 0) return; // 仅响应左键
    pointerStart.current = { x: e.clientX, y: e.clientY };
    draggedRef.current = false;

    // 全局监听 pointermove / pointerup（不依赖 setPointerCapture）
    const onMove = (ev: PointerEvent) => {
      if (!pointerStart.current || draggedRef.current) return;
      const dx = ev.clientX - pointerStart.current.x;
      const dy = ev.clientY - pointerStart.current.y;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        draggedRef.current = true;
        void getCurrentWindow().startDragging().catch(() => {});
      }
    };
    const onUp = () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      if (!pointerStart.current) return;
      const dragged = draggedRef.current;
      pointerStart.current = null;
      draggedRef.current = false;
      if (dragged) return;

      // 双击判定（300ms 内第二次点击）
      const now = Date.now();
      if (now - lastClickTs.current < 300) {
        lastClickTs.current = 0;
        void handleStop();
      } else {
        lastClickTs.current = now;
      }
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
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
    // v2.2.2：仅阻止浏览器默认菜单，打开逻辑已移到 onPointerDown(button=2)
    e.preventDefault();
  }

  function closeMenu() {
    if (!menuOpenRef.current) return;
    menuOpenRef.current = false;
    // v2.37.0：恢复「仅球体区域可点击」，透明区域继续穿透
    void call("floating_ball_set_menu_open", { open: false }).catch(() => {});
    setMenu((m) => (m.open ? { open: false, mounted: m.mounted } : m));
  }

  /** 切换暂停状态（右键菜单触发）
   *
   * v2.28.4 修复（两轮）：
   *
   * 第一轮——暂停无效：focus_pause/focus_resume IPC 仅更新后端数据库，悬浮球状态
   * 依赖主窗口 `floating-ball:state` 事件推送，有延迟。推送到达前 state.running
   * 仍为 true，tick 每秒继续累加，视觉上计时未停。修复：IPC 成功后立即本地更新
   * state（paused/running），running=false 触发 tick useEffect 清理 interval。
   *
   * 第二轮——恢复后计时重置：第一轮在暂停/恢复时 setTick(0)，但 state.seconds
   * 一直是初始值（pomodoro=totalSec 如 1500，free=0），因为悬浮球运行期间无人
   * 推送 state.seconds 更新（主窗口 TaskDetailPanel 关闭时悬浮球自靠 tick 计数：
   * displaySec = seconds ∓ tick）。tick 归零后 displaySec 回跳到 seconds 初始值，
   * 表现为"番茄从 25:00 重新倒、自由计时从 00:00 重新计"。
   * 修复——暂停前先把当前 displaySec 冻结到 state.seconds，再 setTick(0)：
   * - 暂停：seconds = curDisplay（冻结），running=false，tick=0 → 显示 curDisplay
   * - 恢复：seconds = curDisplay（保持冻结值），running=true，tick=0 → 从 curDisplay 继续
   * - session_id 守卫避免竞态期间切换 session 造成串扰 */
  async function handleTogglePause() {
    closeMenu();
    const cur = stateRef.current;
    if (!cur || !cur.session_id) return;
    // 计算当前显示秒数（与下方 render 的 displaySec 公式一致）
    const baseSec = cur.seconds;
    const isPomodoro = cur.mode === "pomodoro";
    const curDisplay = !cur.running
      ? baseSec
      : isPomodoro
      ? Math.max(0, baseSec - tick)
      : baseSec + tick;
    try {
      if (cur.paused) {
        await call("focus_resume", { id: cur.session_id });
        setState((prev) =>
          prev && prev.session_id === cur.session_id
            ? { ...prev, paused: false, running: true, seconds: curDisplay }
            : prev,
        );
        setTick(0);
      } else {
        await call("focus_pause", { id: cur.session_id });
        setState((prev) =>
          prev && prev.session_id === cur.session_id
            ? { ...prev, paused: true, running: false, seconds: curDisplay }
            : prev,
        );
        setTick(0);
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
    // v2.0.0 需求 8：传实际消费秒数，让后端精确记录 actual_minutes。
    // 关键：使用与屏显完全一致的「修正后秒数」(displaySec)，而非 cur.seconds
    // （cur.seconds 是主窗推送的 base 值，在推送间隙或主窗关闭后会滞后于 tick，
    //  导致时长计算错误）。
    // - pomodoro 已消费秒 = 总量 - displaySec(剩余)
    // - free 已消费秒 = displaySec(累计)
    const baseSec = cur.seconds;
    const isPomodoro = cur.mode === "pomodoro";
    const displaySec = !cur.running
      ? baseSec
      : isPomodoro
      ? Math.max(0, baseSec - tick)
      : baseSec + tick;
    const durationSeconds = isPomodoro
      ? Math.max(0, cur.total_seconds - displaySec)
      : Math.max(0, displaySec);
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

  // v2.37.0：窗口失焦 / 被隐藏时兜底关菜单，避免后端停在「整窗可交互」
  useEffect(() => {
    const onBlur = () => closeMenu();
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 点击菜单外关闭菜单（v2.2.1：忽略右键 mousedown，否则右键菜单刚打开就被关闭）
  useEffect(() => {
    if (!menu.open) return;
    const close = () => {
      closeMenu();
    };
    const onMouseDown = (e: MouseEvent) => {
      // 忽略右键的 mousedown（contextmenu 事件会单独处理）
      if (e.button === 2) return;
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
    // v2.37.0：鼠标移出窗口时关闭菜单（窗口穿透后外部点击不再经过本窗口）
    const onLeave: EventListener = () => {
      close();
    };
    window.addEventListener("mousedown", onMouseDown, true);
    window.addEventListener("blur", onBlur);
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("pointerleave", onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu.open]);

  if (!state) {
    return (
      <div
        className="flex h-screen w-screen items-start justify-start bg-transparent p-0"
        data-testid="floating-ball-root"
      >
        <div
          data-testid="floating-ball-loading"
          className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/60 text-[10px] font-medium text-primary-foreground"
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
      className="flex h-screen w-screen items-start justify-start bg-transparent p-0"
      data-testid="floating-ball-root"
    >
      {/* 球形悬浮球：64x64 圆，半透明，整球可拖 + 双击结束 + 右键菜单 */}
      {/* v2.25.1 / T-3088：删除自定义 tooltip 元素，借鉴球体本身原生 title 的方案
          - 原方案：v2.18.0 起的 group-hover 自定义 tooltip 元素，max-w-[200px] + truncate
          - 问题：240x240 透明窗口 + webview，元素仍然撑出窗口导致滚动条
          - 新方案：把"正在计时：xxx"合并到球体本身的 title 属性中
          - 优势：浏览器原生 title 完全不受 240x240 窗口限制，无论任务名多长都不会出现滚动条
          - 副作用：失去 group-hover 即时显示效果（hover 后需等待浏览器原生 tooltip 延迟）
          - 取舍：240x240 窗口本就是悬浮球专用，浏览器原生 tooltip 体验已经够用 */}
      <div
        data-testid="floating-ball"
        data-paused={state.paused ? "true" : "false"}
        onPointerDown={onPointerDown}
        onContextMenu={onContextMenu}
        className="relative flex h-16 w-16 select-none cursor-grab items-center justify-center rounded-full border border-primary/40 bg-primary/60 text-primary-foreground transition-colors active:cursor-grabbing"
        title={buildBallTitle(state.task_title)}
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

        {/* 内圈遮罩（让中间区域可读，保持半透明，比外圈更透以保留层级） */}
        <div className="absolute inset-[3px] rounded-full bg-primary/50" />

        {/* v2.18.0 - v2.25.1：原 hover 自定义 tooltip 元素已删除（T-3088）
            原因：240x240 透明窗口 + webview 自定义元素始终会撑出窗口导致滚动条
            v2.25.1 / T-3088：完全依赖球体原生 title 属性（见 buildBallTitle 纯函数）
            - 浏览器原生 title 不会被 240x240 窗口限制
            - 任务名 + 操作提示合并展示，hover 球体时显示 */}

        {/* 时间文本 */}
        <span
          className="relative z-10 tabular-nums text-[13px] font-semibold tracking-tight text-primary-foreground drop-shadow"
          data-testid="floating-ball-time"
        >
          {fmt}
        </span>

        {/* 暂停指示 */}
        {state.paused && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center rounded-full bg-primary/70"
            data-testid="floating-ball-pause-overlay"
          >
            <Pause className="h-5 w-5 text-primary-foreground" data-testid="floating-ball-pause-icon" />
          </div>
        )}

        {/* 隐藏的指示（测试用） */}
        <span data-testid="floating-ball-mode" className="hidden">
          {state.mode}
        </span>
        <span data-testid="floating-ball-state-icon" className="hidden">
          {state.paused ? "paused" : state.running ? "running" : "stopped"}
        </span>

        {/* 右键菜单（v2.37.0：窗口临时扩展到 240x240，菜单向右下方展开） */}
        {menu.mounted && (
          <div
            data-testid="floating-ball-context-menu"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            className={cn(
              "absolute left-full top-0 z-50 ml-2 min-w-[120px] rounded-md border border-border bg-popover p-1.5 text-xs text-popover-foreground shadow-2xl transition-opacity",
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
          </div>
        )}
      </div>
    </div>
  );
}

/** 简易 className 合并（不依赖外部 utils/避免循环 import） */
function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
