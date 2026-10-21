/**
 * 任务提醒弹出窗口（Tauri 自绘子窗口，v2.6.8 / 任务 41-22）
 *
 * 风格：参考滴答清单的极简设计 + 自绘标题栏 + 圆角透明背景。
 *
 * 关键变更（v2.6.8，相对 v2.6.7）：
 * - **布局重设计**：按钮（完成 / 稍后提醒）放**底部**，中间区域显示**任务名称**，
 *   顶部是 Lucide Bell 图标 + 时间（深蓝）
 * - **取消"完成"按钮的 ✓ 图标**：v2.6.7 及之前的「完成」按钮左侧带 `Check` 图标，
 *   v2.6.8 改为纯文字"完成"，更清爽
 * - **稍后提醒改为打开独立弹窗**：v2.6.7 的浮动菜单在主弹窗 300×150 内嵌浮层 → 受限于
 *   主弹窗尺寸 + webview 裁剪，只能显示 1 个「明天」。v2.6.8 改为点击「稍后提醒」
 *   → 调用 `reminder_show_snooze` 打开独立的 Tauri 子窗口（SnoozePopup.tsx），
 *   圆角 + 右上角关闭按钮 + 无「返回」+ 完整显示 6 个预设
 *
 * 布局（关闭态）：
 * ┌────────────────────────────────┐
 * │ [🔔] 今天，20:25（深蓝）  [X] │  ← 拖动区：Lucide Bell + 时间（深蓝）+ 关闭
 * │                                │
 * │ 任务/子任务名称（中间显示）    │  ← 中间区域：任务名
 * │                                │
 * │        [完成]  [稍后提醒]      │  ← 底部双按钮
 * └────────────────────────────────┘
 *                          ↓ 点击「稍后提醒」打开 SnoozePopup 独立窗口
 *                          ┌──────────────────┐
 *                          │ 15 分钟      [X] │  ← 右上角关闭
 *                          │ 30 分钟          │
 *                          │ 1 小时           │
 *                          │ 3 小时           │
 *                          │ 明天上午         │
 *                          │ 明天             │
 *                          └──────────────────┘
 */

import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { X as XIcon, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { call } from "@/lib/tauri";
import type { DueReminder } from "@/types/reminder";

/** 窗口宽度（与后端 reminder.rs POPUP_WIDTH 保持一致，300px） */
const POPUP_WIDTH = 300;
/** 窗口高度（v2.6.8：150px 不变，按钮在底部 + 任务名在中间） */
const POPUP_HEIGHT = 150;

/** v2.6.7：html 根元素 class，让 CSS 把 body 变透明以露出圆角卡片 */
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
 * 弹窗图标（v2.6.7：Lucide Bell SVG）
 * v2.6.8：尺寸 20×20（h-5 w-5）保持不变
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
  const [completing, setCompleting] = useState(false);
  const [openingSnooze, setOpeningSnooze] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** 已播放过提示音的提醒标识（事件 + 拉取双通道可能收到同一条） */
  const lastPlayedRef = useRef<string | null>(null);

  // v2.6.7：挂载时给 html 根元素加 class，CSS 让 body 变透明 → 整个窗口呈圆角
  useEffect(() => {
    document.documentElement.classList.add(HTML_CLASS);
    return () => {
      document.documentElement.classList.remove(HTML_CLASS);
    };
  }, []);

  // 接收提醒数据：事件 + 主动拉取双通道（v2.28.6）
  // 窗口 webview 加载慢时，后端 emit 可能早于 listen 注册而永久丢失；
  // mount 后通过 reminder_popup_data 拉取后端保存的数据兜底。
  useEffect(() => {
    let disposed = false;

    const applyData = (payload: DueReminder) => {
      if (disposed) return;
      setData(payload);
      const key = `${payload.task_id}:${payload.sub_task_id ?? ""}:${payload.remind_at}`;
      if (lastPlayedRef.current === key) return;
      lastPlayedRef.current = key;
      try {
        const audio = new Audio("/Task-Reminder.mp3");
        audio.volume = 0.7;
        audio.play().catch(() => {});
        audioRef.current = audio;
      } catch {
        /* noop */
      }
    };

    const unlisten = listen<DueReminder>("reminder:popup-data", (e) => applyData(e.payload));
    void call<DueReminder | null>("reminder_popup_data")
      .then((pending) => {
        if (pending) applyData(pending);
      })
      .catch((e) => {
        console.warn("[reminder-popup] 拉取提醒数据失败:", e);
      });

    return () => {
      disposed = true;
      void unlisten.then((u) => u());
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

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

  /**
   * 稍后提醒：v2.6.8 改为打开独立子窗口（SnoozePopup）
   * 而不是在主弹窗内嵌浮动菜单（v2.6.7 浮动菜单受限于主弹窗尺寸被裁剪）
   */
  const handleOpenSnooze = async () => {
    if (!data || openingSnooze) return;
    setOpeningSnooze(true);
    try {
      await call("reminder_show_snooze", {
        taskId: data.task_id,
        subTaskId: data.sub_task_id ?? null,
      });
    } catch (e) {
      console.error("[reminder-popup] 打开稍后提醒弹窗失败:", e);
    } finally {
      setOpeningSnooze(false);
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
      <div className="relative flex w-full flex-col rounded-[14px] bg-card p-2.5 shadow-lg">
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
            {/* 时间用深蓝色 text-blue-800 醒目 */}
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

        {/* v2.6.8：中间区域显示任务/子任务名（flex-1 让它撑满中间空间） */}
        <div
          className="my-1.5 flex-1 overflow-hidden"
          data-tauri-drag-region
        >
          <p
            className="line-clamp-2 text-sm leading-snug"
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
        </div>

        {/* v2.6.8：底部双按钮（完成 + 稍后提醒），靠近弹窗下边缘 */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            className="h-7 flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={handleComplete}
            disabled={completing}
            data-testid="reminder-complete-btn"
          >
            {/* v2.6.8：取消"✓"图标，纯文字"完成" */}
            {completing ? "处理中…" : "完成"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 flex-1 border-border bg-card"
            onClick={handleOpenSnooze}
            disabled={openingSnooze}
            data-testid="reminder-snooze-btn"
          >
            稍后提醒
          </Button>
        </div>
      </div>
    </div>
  );
}
