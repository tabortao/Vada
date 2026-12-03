/**
 * 喝水 / 站立提醒弹窗（Tauri 子窗口，v2.32.0 / T-3126）
 *
 * 窗口规格（与后端 `commands/water_reminder.rs` 常量一致）：
 * - 350×180 逻辑像素（v2.32.2 由 420×189 缩小，与作息提醒完全一致），无边框 + 透明背景
 * - 主显示器右下角：右侧 16px 边距、底部紧邻 Windows 任务栏（work_area 零间隙）
 * - 不抢焦点；`show()` 由 main.tsx 在 React mount 后统一调用
 * - 内部布局整体等比缩小：吉祥物 104 → 88、标题 24 → 20、按钮 32 → 28
 *
 * 行为：
 * - 5 秒后自动关闭（底部进度条同步收缩）
 * - drink：主按钮「喝了 250ml」写记录后关闭；次按钮「稍后」只关闭
 * - stand：主按钮「起来活动」关闭
 *
 * 数据送达：事件 `water-reminder:popup-data` + 主动拉取 `water_reminder_popup_data`
 * 双通道，消除 webview 加载慢导致事件丢失的竞态。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { X as XIcon } from "lucide-react";
import { call } from "@/lib/tauri";
import { cn } from "@/lib/cn";
import { buildWaterReminderCopy } from "@/lib/waterReminder";
import { WaterMascot } from "@/components/features/water-reminder/WaterMascot";
import { StretchMascot } from "@/components/features/water-reminder/StretchMascot";
import { isWaterReminderKind, type WaterReminderPayload } from "@/types/waterReminder";

/** html 根元素 class：CSS 把 body 变透明 → 露出圆角卡片 */
const HTML_CLASS = "water-reminder-window";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

/** 数值兜底，避免 NaN 进入文案 */
function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

/** 边界数据归一化（类型守卫，不使用 `as`） */
function toPayload(raw: unknown): WaterReminderPayload | null {
  if (!isRecord(raw) || !isWaterReminderKind(raw.kind)) return null;
  return {
    kind: raw.kind,
    fired_at: typeof raw.fired_at === "string" ? raw.fired_at : "",
    amount_ml: num(raw.amount_ml, 250),
    today_total_ml: num(raw.today_total_ml),
    today_cups: num(raw.today_cups),
    stand_delay_minutes: num(raw.stand_delay_minutes, 20),
    // v2.32.1：卡片停留秒数（喝水 / 站立分别配置，缺省 10 秒）
    auto_close_seconds: num(raw.auto_close_seconds, 10),
  };
}

export function WaterReminderPopup() {
  const [payload, setPayload] = useState<WaterReminderPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closingRef = useRef(false);

  // 透明背景 class
  useEffect(() => {
    document.documentElement.classList.add(HTML_CLASS);
    return () => {
      document.documentElement.classList.remove(HTML_CLASS);
    };
  }, []);

  // 数据双通道
  useEffect(() => {
    let disposed = false;
    const apply = (raw: unknown) => {
      if (disposed) return;
      const next = toPayload(raw);
      if (next) setPayload(next);
    };
    const unlisten = listen<unknown>("water-reminder:popup-data", (e) => apply(e.payload));
    void call<unknown>("water_reminder_popup_data")
      .then(apply)
      .catch(() => {
        // 拉取失败时等待事件通道 / 自动关闭兜底
      });
    return () => {
      disposed = true;
      void unlisten.then((u) => u());
    };
  }, []);

  /** 关闭弹窗（只关闭，不跳转） */
  const dismiss = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    try {
      await call("water_reminder_dismiss");
    } catch {
      // 窗口可能已被系统关闭，忽略
    }
  }, []);

  // v2.32.1：按设置自动关闭（默认 10 秒，3–60 秒）；payload 更新时重置计时
  const autoCloseSeconds = Math.min(
    60,
    Math.max(3, payload?.auto_close_seconds || 10),
  );
  useEffect(() => {
    if (!payload || busy) return;
    const timer = setTimeout(() => {
      void dismiss();
    }, autoCloseSeconds * 1000);
    return () => clearTimeout(timer);
  }, [payload, autoCloseSeconds, dismiss, busy]);

  /** 记录饮水 + 关闭 */
  const handleDrink = async () => {
    if (!payload || busy) return;
    setBusy(true);
    setError(null);
    try {
      await call("water_log_add", { amountMl: payload.amount_ml });
      await dismiss();
    } catch {
      // 写入失败：保持卡片可见，让用户重试，而不是静默关闭
      setError("记录失败，请重试");
    } finally {
      setBusy(false);
    }
  };

  if (!payload) {
    return (
      <div
        data-testid="water-reminder-loading"
        className="work-reminder-card flex h-[180px] w-[350px] items-center justify-center border border-border/60 bg-card"
      >
        <div className="text-xs text-muted-foreground">加载中…</div>
      </div>
    );
  }

  const copy = buildWaterReminderCopy(payload, new Date());
  const isStand = payload.kind === "stand";

  return (
    <div
      data-testid="water-reminder-popup"
      className="work-reminder-card relative flex h-[180px] w-[350px] items-center gap-2.5 overflow-hidden border border-border/60 bg-card px-3.5 py-3 text-card-foreground shadow-lg"
    >
      {/* 主题渐变光晕 */}
      <div className="work-reminder-glow pointer-events-none absolute inset-0" />

      {/* 左：吉祥物（喝水 / 伸展两套动画） */}
      <div className="relative z-10 flex w-[88px] shrink-0 items-center justify-center">
        {isStand ? <StretchMascot size={88} /> : <WaterMascot size={88} />}
      </div>

      {/* 右：文案 + 按钮 */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col self-stretch">
        <div className="flex items-start justify-between gap-2" data-tauri-drag-region>
          <span
            data-testid="water-reminder-caption"
            className="text-[11px] font-medium tracking-wide text-muted-foreground"
            data-tauri-drag-region
          >
            {copy.caption}
          </span>
          <button
            type="button"
            data-testid="water-reminder-close"
            onClick={() => void dismiss()}
            aria-label="关闭"
            className="-mr-1 -mt-0.5 rounded-full p-1 text-muted-foreground/80 transition-colors hover:bg-secondary hover:text-foreground"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>

        <h2
          data-testid="water-reminder-title"
          className="mt-0.5 truncate text-[20px] font-bold leading-tight text-card-foreground"
          data-tauri-drag-region
        >
          {copy.title}
        </h2>

        <p
          data-testid="water-reminder-message"
          className={cn(
            "mt-1 line-clamp-2 text-[12px] leading-snug",
            error ? "text-destructive" : "text-muted-foreground",
          )}
          data-tauri-drag-region
        >
          {error ?? copy.message}
        </p>

        <div className="mt-auto flex items-center justify-end gap-2">
          {!isStand && (
            <button
              type="button"
              data-testid="water-reminder-later"
              onClick={() => void dismiss()}
              className="h-7 rounded-full px-3 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              稍后
            </button>
          )}
          <button
            type="button"
            data-testid="water-reminder-action"
            onClick={() => {
              if (isStand) void dismiss();
              else void handleDrink();
            }}
            disabled={busy}
            className={
              isStand
                ? "work-reminder-cta h-7 rounded-full bg-accent px-4 text-[12.5px] font-semibold text-accent-foreground transition-transform hover:scale-[1.03] active:scale-95 disabled:opacity-70"
                : "work-reminder-cta h-7 rounded-full bg-primary px-4 text-[12.5px] font-semibold text-primary-foreground transition-transform hover:scale-[1.03] active:scale-95 disabled:opacity-70"
            }
          >
            {copy.actionLabel}
          </button>
        </div>
      </div>

      {/* 自动关闭倒计时进度条（key 重置动画） */}
      <div
        key={`${payload.kind}-${payload.fired_at}`}
        data-testid="water-reminder-countdown"
        className={
          isStand
            ? "vada-reminder-countdown absolute bottom-0 left-0 h-[3px] bg-accent/70"
            : "vada-reminder-countdown absolute bottom-0 left-0 h-[3px] bg-primary/70"
        }
        style={{ animationDuration: `${autoCloseSeconds}s` }}
      />
    </div>
  );
}
