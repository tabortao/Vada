/**
 * 任务提醒弹出窗口（Tauri 自绘子窗口，v2.6.7 / 任务 41-21）
 *
 * 风格：参考滴答清单的极简设计 + 自绘标题栏 + 圆角透明背景。
 *
 * 关键变更（v2.6.7，相对 v2.6.6）：
 * - 图标改用 Lucide `Bell` SVG（v2.6.6 仍用 base64 PNG 嵌入 32x32.png，
 *   虽然 base64 长度 2812 与源文件完全匹配，但用户反馈在生产包中图标仍不显示）。
 *   SVG 图标 100% 可靠渲染 + 语义正确（铃铛=提醒）+ 任意尺寸清晰。
 * - 保持 300×150、时间深蓝、snooze 浮层在按钮上方 + 浮层宽度 = 按钮宽度。
 *
 * 布局（关闭态）：
 * ┌────────────────────────────────┐
 * │ [🔔] 今天，20:25（深蓝）  [X] │  ← 拖动区：Lucide Bell + 时间（深蓝）+ 关闭
 * │ 任务/子任务名称                 │
 * │            [完成]  [稍后提醒]   │  ← 双按钮
 * └────────────────────────────────┘
 *                       ↑ 点击「稍后提醒」时浮层从按钮上方弹出
 *                       ┌──────────────┐
 *                       │ 15 分钟       │
 *                       │ 30 分钟       │  ← 浮层宽度 = 按钮宽度
 *                       │ 1 小时        │
 *                       │ 3 小时        │
 *                       │ 明天上午      │
 *                       │ 明天         │
 *                       │ ← 返回        │
 *                       └──────────────┘
 */

import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Check, ChevronRight, ChevronLeft, X as XIcon, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { call } from "@/lib/tauri";
import {
  SNOOZE_PRESETS,
  type DueReminder,
  type SnoozePreset,
} from "@/types/reminder";

/** 窗口宽度（与后端 reminder.rs POPUP_WIDTH 保持一致，300px） */
const POPUP_WIDTH = 300;
/** 窗口高度（关闭态 = 展开态，v2.6.6 浮层在按钮上方不撑高窗口） */
const POPUP_HEIGHT = 150;

/** v2.6.6：html 根元素 class，让 CSS 把 body 变透明以露出圆角卡片 */
const HTML_CLASS = "reminder-popup-window";

/** 格式化 HH:mm（24h） */
function formatHm(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 计算 "今天，20:25" / "明天，09:00" 字符串（v2.6.3 起使用中文逗号 + 空格）
 */
function formatRemindHeader(now: Date, remindAt: string): string {
  const remindDate = new Date(remindAt);
  if (Number.isNaN(remindDate.getTime())) {
    return `今天，${formatHm(now)}`;
  }
  const sameDay =
    now.getFullYear() === remindDate.getFullYear() &&
    now.getMonth() === remindDate.getMonth() &&
    now.getDate() === remindDate.getDate();
  return sameDay
    ? `今天，${formatHm(remindDate)}`
    : `明天，${formatHm(remindDate)}`;
}

/**
 * 弹窗图标（v2.6.7：改用 Lucide Bell SVG）
 *
 * 历史：v2.6.4 → v2.6.6 使用 base64 嵌入 32x32.png，
 *       在生产包中图标始终不显示（可能是 Tauri webview 对长 data URL 的解码问题）。
 *       v2.6.7 改用 Lucide `Bell` SVG 图标 — 100% 可靠渲染 + 语义正确（铃铛=提醒）。
 */
function ReminderIcon() {
  return (
    <Bell
      data-testid="reminder-icon"
      className="h-5 w-5 text-blue-700 dark:text-blue-300"
      strokeWidth={2}
      aria-hidden="true"
    />
  );
}

export function ReminderPopup() {
  const [data, setData] = useState<DueReminder | null>(null);
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [snoozing, setSnoozing] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** v2.6.6：测量「稍后提醒」按钮的宽度，让浮层宽度 = 按钮宽度 */
  const snoozeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [snoozeBtnWidth, setSnoozeBtnWidth] = useState<number>(140);

  // v2.6.6：挂载时给 html 根元素加 class，CSS 让 body 变透明 → 整个窗口呈圆角
  useEffect(() => {
    document.documentElement.classList.add(HTML_CLASS);
    return () => {
      document.documentElement.classList.remove(HTML_CLASS);
    };
  }, []);

  // v2.6.6：测量「稍后提醒」按钮宽度
  useEffect(() => {
    if (snoozeBtnRef.current) {
      setSnoozeBtnWidth(snoozeBtnRef.current.offsetWidth);
    }
  }, [data]);

  // 接收提醒数据
  useEffect(() => {
    const unlisten = listen<DueReminder>("reminder:popup-data", (e) => {
      setData(e.payload);
      try {
        const audio = new Audio("/Task-Reminder.mp3");
        audio.volume = 0.7;
        audio.play().catch(() => {});
        audioRef.current = audio;
      } catch {
        /* noop */
      }
    });
    return () => {
      void unlisten.then((u) => u());
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // v2.6.6：snooze 浮层展开时不需要调整窗口高度（浮层在按钮上方，从窗口内向上展开）
  // 浮层用 absolute bottom-full 定位，最大高度受限于窗口顶部 → 用 overflow-hidden 在父容器上
  // 父容器加 overflow-visible 让浮层能突破父容器边界显示

  /** 完成：标记任务完成 + 关闭窗口 */
  const handleComplete = async () => {
    if (!data || completing) return;
    setCompleting(true);
    try {
      if (data.sub_task_id) {
        await call("sub_task_toggle_complete", { id: data.sub_task_id });
      } else {
        await call("task_complete", { id: data.task_id });
      }
    } catch (e) {
      console.error("[reminder-popup] 完成操作失败:", e);
    } finally {
      try {
        await call("reminder_dismiss");
      } catch {
        /* noop */
      }
      setCompleting(false);
    }
  };

  /** 稍后提醒：根据预设计算 delay_minutes 并 snooze */
  const handleSnooze = async (preset: SnoozePreset) => {
    if (!data || snoozing) return;
    setSnoozing(true);
    try {
      const delayMinutes = preset.computeDelayMinutes(new Date());
      await call("reminder_snooze", {
        input: {
          task_id: data.task_id,
          delay_minutes: delayMinutes,
          sub_task_id: data.sub_task_id ?? null,
        },
      });
    } catch (e) {
      console.error("[reminder-popup] 稍后提醒失败:", e);
    } finally {
      try {
        await call("reminder_dismiss");
      } catch {
        /* noop */
      }
      setSnoozing(false);
      setSnoozeOpen(false);
    }
  };

  /** 自绘关闭按钮 */
  const handleClose = async () => {
    try {
      await call("reminder_dismiss");
    } catch {
      /* noop */
    }
  };

  if (!data) {
    return (
      <div
        data-testid="reminder-loading"
        className="flex h-screen w-screen items-center justify-center rounded-[14px] bg-card/95"
      >
        <div className="text-sm text-muted-foreground">加载中…</div>
      </div>
    );
  }

  const now = new Date();
  const timeStr = formatRemindHeader(now, data.remind_at);

  return (
    <div
      className="flex h-screen w-screen items-stretch p-0"
      data-testid="reminder-popup"
    >
      <div className="relative flex w-full flex-col gap-1.5 overflow-visible rounded-[14px] bg-card p-2.5 shadow-lg">
        {/* 顶部：图标 + 时间（深蓝）+ 关闭按钮（拖动区域） */}
        <div
          className="flex items-center justify-between"
          data-tauri-drag-region
        >
          <div
            className="flex items-center gap-1.5"
            data-testid="reminder-header"
            data-tauri-drag-region
          >
            <div data-tauri-drag-region>
              <ReminderIcon />
            </div>
            {/* v2.6.6：时间用深蓝色 text-blue-800 醒目 */}
            <span
              className="text-xs font-semibold text-blue-800 dark:text-blue-300"
              data-testid="reminder-time"
              data-tauri-drag-region
            >
              {timeStr}
            </span>
          </div>
          <button
            type="button"
            data-testid="reminder-close-btn"
            onClick={handleClose}
            className="text-muted-foreground/60 hover:text-muted-foreground"
            aria-label="关闭"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 任务/子任务名 */}
        <p
          className="line-clamp-1 text-sm leading-snug"
          data-testid="reminder-task-title"
          data-tauri-drag-region
        >
          {data.sub_task_id ? (
            <>
              <span className="text-muted-foreground/70">{data.task_title}</span>
              <span className="mx-1 text-muted-foreground/40">›</span>
              <span className="font-medium">{data.sub_task_title}</span>
            </>
          ) : (
            <span className="font-medium">{data.task_title}</span>
          )}
        </p>

        {/* 双按钮（v2.6.6：相对定位容器让浮层在「稍后提醒」按钮上方展开） */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            className="h-7 flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={handleComplete}
            disabled={completing}
            data-testid="reminder-complete-btn"
          >
            <Check className="mr-1 h-3 w-3" />
            {completing ? "处理中…" : "完成"}
          </Button>
          {/* 「稍后提醒」按钮 + 上方浮层（用 relative 父容器） */}
          <div className="relative flex-1">
            <Button
              ref={snoozeBtnRef}
              variant="outline"
              size="sm"
              className="h-7 w-full border-border bg-card"
              onClick={() => setSnoozeOpen((v) => !v)}
              disabled={snoozing}
              data-testid="reminder-snooze-btn"
            >
              稍后提醒
              <ChevronRight className="ml-1 h-3 w-3" />
            </Button>
            {/* v2.6.6：浮层在按钮上方展开，宽度 = 按钮宽度 */}
            {snoozeOpen && (
              <div
                className="absolute bottom-full right-0 mb-1 flex flex-col gap-0.5 overflow-hidden rounded-[10px] border border-border bg-popover p-1 shadow-lg"
                style={{ width: snoozeBtnWidth }}
                data-testid="snooze-menu"
              >
                {SNOOZE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`snooze-option-${preset.id}`}
                    onClick={() => handleSnooze(preset)}
                    disabled={snoozing}
                    className="h-7 w-full rounded-md text-left text-xs hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
                  >
                    <span className="px-2.5">{preset.label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="snooze-back-btn"
                  onClick={() => setSnoozeOpen(false)}
                  className="mt-0.5 flex h-6 w-full items-center justify-center rounded-md text-[11px] text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  <ChevronLeft className="mr-1 h-3 w-3" />
                  返回
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
