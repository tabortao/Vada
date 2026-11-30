/**
 * 上下班作息提醒弹窗（Tauri 子窗口，v2.31.0 / T-3125）
 *
 * 窗口规格（与后端 `commands/work_reminder.rs` 常量保持一致）：
 * - 350×180 逻辑像素（v2.32.2 由 420×189 缩小），无边框 + 透明背景 → 整个窗口呈现为一张圆角卡片
 * - 位置：主显示器「水平居中 + 垂直 12%」（多屏时固定主屏）
 * - 置顶 / 不进任务栏；`show()` 由 main.tsx 在 React mount 后统一调用
 *
 * 布局（v2.32.2 整体等比缩小：吉祥物 104 → 88、标题 24 → 20、按钮 32 → 28）：
 * ┌────────────────────────────────────────┐
 * │  [云朵猫]   11月26日 周四 · 20:28  [X] │  ← caption + 关闭
 * │   88px      今天辛苦啦                  │  ← 主标题
 * │             今天已完成 5 件，早点下班～ │  ← 副文案
 * │                               [收工]   │  ← 橙色渐变按钮
 * └────────────────────────────────────────┘
 *
 * 数据送达：事件 `work-reminder:popup-data` + 主动拉取 `work_reminder_popup_data`
 * 双通道（消除 webview 加载慢导致事件永久丢失的竞态，与 ReminderPopup 一致）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { X as XIcon } from "lucide-react";
import { call } from "@/lib/tauri";
import { buildWorkReminderCopy } from "@/lib/workReminder";
import { Mascot } from "@/components/features/work-reminder/Mascot";
import { isWorkReminderKind, type WorkReminderPayload } from "@/types/workReminder";

/** html 根元素 class：CSS 把 body 变透明 → 露出圆角卡片 */
const HTML_CLASS = "work-reminder-window";

/** 是否为普通对象（IPC 边界校验） */
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

/** 数值兜底（统计缺失 / 类型异常时按 0 处理，避免 NaN 进入文案） */
function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

/**
 * 把 IPC 原始数据归一化为 `WorkReminderPayload`
 *
 * 来自后端的边界数据，用类型守卫逐字段校验，不使用 `as` 断言到业务类型。
 * 形状不合法（缺 kind）时返回 null，页面保持「加载中」而不是渲染错乱。
 */
function toPayload(raw: unknown): WorkReminderPayload | null {
  if (!isRecord(raw) || !isWorkReminderKind(raw.kind)) return null;
  const stats = isRecord(raw.stats) ? raw.stats : {};
  return {
    kind: raw.kind,
    fired_at: typeof raw.fired_at === "string" ? raw.fired_at : "",
    stats: {
      today_todo: num(stats.today_todo),
      today_done: num(stats.today_done),
      active_projects: num(stats.active_projects),
      overdue_tasks: num(stats.overdue_tasks),
    },
    // v2.32.1：卡片停留秒数（后端配置，缺省 5 秒）
    auto_close_seconds: num(raw.auto_close_seconds, 5),
  };
}

export function WorkReminderPopup() {
  const [payload, setPayload] = useState<WorkReminderPayload | null>(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  // 挂载时加 html class（透明背景），卸载清理
  useEffect(() => {
    document.documentElement.classList.add(HTML_CLASS);
    return () => {
      document.documentElement.classList.remove(HTML_CLASS);
    };
  }, []);

  // 数据双通道：事件推送 + mount 后主动拉取兜底
  useEffect(() => {
    let disposed = false;

    const apply = (raw: unknown) => {
      if (disposed) return;
      const next = toPayload(raw);
      if (next) setPayload(next);
    };

    const unlisten = listen<unknown>("work-reminder:popup-data", (e) => apply(e.payload));
    void call<unknown>("work_reminder_popup_data")
      .then(apply)
      .catch((e) => {
        // eslint-disable-next-line no-console
        console.warn("[work-reminder] 拉取弹窗数据失败:", e);
      });

    return () => {
      disposed = true;
      void unlisten.then((u) => u());
    };
  }, []);

  /** 关闭弹窗（X 与主按钮共用；仅关闭，不跳转） */
  const handleClose = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    try {
      await call("work_reminder_dismiss");
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("[work-reminder] 关闭弹窗失败:", e);
    } finally {
      setClosing(false);
    }
  }, []);

  // v2.32.1：按设置自动关闭（默认 5 秒，3–60 秒），payload 更新时重置
  const autoCloseSeconds = Math.min(
    60,
    Math.max(3, payload?.auto_close_seconds || 5),
  );
  useEffect(() => {
    if (!payload) return;
    const timer = setTimeout(() => {
      void handleClose();
    }, autoCloseSeconds * 1000);
    return () => clearTimeout(timer);
  }, [payload, autoCloseSeconds, handleClose]);

  if (!payload) {
    return (
      <div
        data-testid="work-reminder-loading"
        className="work-reminder-card flex h-[180px] w-[350px] items-center justify-center border border-border/60 bg-card"
      >
        <div className="text-xs text-muted-foreground">加载中…</div>
      </div>
    );
  }

  const copy = buildWorkReminderCopy(payload, new Date());

  return (
    <div
      data-testid="work-reminder-popup"
      className="work-reminder-card relative flex h-[180px] w-[350px] items-center gap-2.5 overflow-hidden border border-border/60 bg-card px-3.5 py-3 text-card-foreground shadow-lg"
    >
      {/* 主题渐变光晕：主色（左上）+ 强调色（右下），随 8 套主题自动变化 */}
      <div className="work-reminder-glow pointer-events-none absolute inset-0" />

      {/* 左：吉祥物 */}
      <div className="relative z-10 flex w-[88px] shrink-0 items-center justify-center">
        <Mascot kind={payload.kind} size={88} />
      </div>

      {/* 右：文案 + 按钮 */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col self-stretch">
        <div className="flex items-start justify-between gap-2" data-tauri-drag-region>
          <span
            data-testid="work-reminder-caption"
            className="text-[11px] font-medium tracking-wide text-muted-foreground"
            data-tauri-drag-region
          >
            {copy.caption}
          </span>
          <button
            type="button"
            data-testid="work-reminder-close"
            onClick={handleClose}
            aria-label="关闭"
            className="-mr-1 -mt-0.5 rounded-full p-1 text-muted-foreground/80 transition-colors hover:bg-secondary hover:text-foreground"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>

        <h2
          data-testid="work-reminder-title"
          className="mt-0.5 truncate text-[20px] font-bold leading-tight text-card-foreground"
          data-tauri-drag-region
        >
          {copy.title}
        </h2>

        <p
          data-testid="work-reminder-message"
          className="mt-1 line-clamp-2 text-[12px] leading-snug text-muted-foreground"
          data-tauri-drag-region
        >
          {copy.message}
        </p>

        <div className="mt-auto flex justify-end">
          <button
            type="button"
            data-testid="work-reminder-action"
            onClick={handleClose}
            disabled={closing}
            className="work-reminder-cta h-7 rounded-full bg-accent px-4 text-[12.5px] font-semibold text-accent-foreground transition-transform hover:scale-[1.03] active:scale-95 disabled:opacity-70"
          >
            {copy.actionLabel}
          </button>
        </div>
      </div>

      {/* v2.32.1：按设置自动关闭的倒计时进度条 */}
      <div
        key={payload.fired_at}
        data-testid="work-reminder-countdown"
        className="vada-reminder-countdown absolute bottom-0 left-0 h-[3px] bg-accent/70"
        style={{ animationDuration: `${autoCloseSeconds}s` }}
      />
    </div>
  );
}
