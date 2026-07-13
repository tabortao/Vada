/**
 * 任务提醒弹出窗口（Tauri 子窗口）
 *
 * 布局（桌面右下角，无透明边框）：
 * ┌─────────────────────────────────────┐
 * │ [图标]  任务提醒          2026-07-12 │
 * │         14:30                       │
 * │─────────────────────────────────────│
 * │                                     │
 * │  任务内容文本（最多 2 行省略）        │
 * │                                     │
 * │─────────────────────────────────────│
 * │         [完成]    [稍后提醒]         │
 * └─────────────────────────────────────┘
 *
 * 数据来源：监听 "reminder:popup-data" 事件
 * 窗口特点：透明背景、无标题栏、always_on_top、右下角定位
 */

import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Bell, Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { call } from "@/lib/tauri";
import { toLocalDatetimeInput } from "@/lib/format";
import type { DueReminder } from "@/types/reminder";

export function ReminderPopup() {
  const [data, setData] = useState<DueReminder | null>(null);
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [snoozing, setSnoozing] = useState(false);
  const [snoozeTime, setSnoozeTime] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // 透明背景
  useEffect(() => {
    document.documentElement.classList.add("reminder-popup-window");
    document.body.classList.add("reminder-popup-window");
    return () => {
      document.documentElement.classList.remove("reminder-popup-window");
      document.body.classList.remove("reminder-popup-window");
    };
  }, []);

  // 接收提醒数据
  useEffect(() => {
    const unlisten = listen<DueReminder>("reminder:popup-data", (e) => {
      setData(e.payload);
      // 播放音效
      try {
        const audio = new Audio("/Task-Reminder.mp3");
        audio.volume = 0.7;
        audio.play().catch(() => {});
        audioRef.current = audio;
      } catch {
        // 忽略播放失败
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

  /** 完成：标记任务完成 + 关闭窗口 */
  const handleComplete = async () => {
    if (!data || completing) return;
    setCompleting(true);
    try {
      if (data.sub_task_id) {
        console.log("[reminder-popup] 标记子任务完成:", data.sub_task_id, data.sub_task_title);
        await call("sub_task_toggle_complete", { id: data.sub_task_id });
      } else {
        console.log("[reminder-popup] 标记任务完成:", data.task_id, data.task_title);
        await call("task_complete", { id: data.task_id });
      }
      console.log("[reminder-popup] 完成操作成功");
    } catch (e) {
      console.error("[reminder-popup] 完成操作失败:", e);
    } finally {
      // 无论成功与否，关闭弹窗
      try {
        await call("reminder_dismiss");
      } catch {
        // 忽略
      }
      setCompleting(false);
    }
  };

  /** 稍后提醒：根据用户选择的时间设置新提醒 */
  const handleSnooze = async () => {
    if (!data || snoozing || !snoozeTime) return;
    setSnoozing(true);
    try {
      // snoozeTime 是本地时间字符串，new Date() 会按本地时区解析
      const target = new Date(snoozeTime);
      const delayMinutes = Math.max(1, Math.round((target.getTime() - Date.now()) / 60000));
      await call("reminder_snooze", {
        input: {
          task_id: data.task_id,
          delay_minutes: delayMinutes,
          sub_task_id: data.sub_task_id ?? null,
        },
      });
    } catch (e) {
      console.error("稍后提醒失败:", e);
    } finally {
      try {
        await call("reminder_dismiss");
      } catch {
        // 忽略
      }
      setSnoozing(false);
    }
  };

  // 打开稍后提醒时初始化默认时间为当前 + 30 分钟（本地时间）
  const openSnooze = () => {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    setSnoozeTime(toLocalDatetimeInput(d));
    setSnoozeOpen(true);
  };

  if (!data) {
    return (
      <div className="flex min-h-screen w-screen items-center justify-center bg-transparent">
        <div className="text-sm text-muted-foreground">加载中…</div>
      </div>
    );
  }

  const now = new Date();
  const dateStr = now.toLocaleDateString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
  });
  const timeStr = now.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return (
    <div className="flex min-h-screen w-screen items-end justify-end bg-transparent">
      <div
        className="w-full rounded-xl border border-border bg-card shadow-2xl"
        data-testid="reminder-popup"
      >
        {/* 头部：图标 + 标题 + 时间 */}
        <div className="flex items-start gap-3 p-4 pb-2">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <Bell className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">任务提醒</span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {dateStr} {timeStr}
              </span>
            </div>
          </div>
        </div>

        {/* 任务内容 */}
        <div className="px-4 pb-1">
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {data.sub_task_id ? (
              <>
                <span className="text-muted-foreground/60">{data.task_title}</span>
                <span className="mx-1 text-muted-foreground/40">›</span>
                <span className="font-medium text-foreground">{data.sub_task_title}</span>
              </>
            ) : (
              data.task_title
            )}
          </p>
        </div>

        {/* 分隔线 */}
        <div className="mx-4 border-t border-border" />

        {/* 底部按钮 */}
        <div className="flex items-center gap-2 p-3">
          <Button
            size="sm"
            className="bg-primary hover:bg-primary/90"
            onClick={handleComplete}
            disabled={completing}
          >
            <Check className="mr-1 h-3 w-3" />
            {completing ? "处理中…" : "完成"}
          </Button>

          {/* 稍后提醒按钮 */}
          {!snoozeOpen ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={openSnooze}
              disabled={snoozing}
            >
              <Clock className="mr-1.5 h-3.5 w-3.5" />
              稍后提醒
            </Button>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="datetime-local"
                className="h-8 rounded border border-border bg-background px-2 text-xs"
                value={snoozeTime}
                onChange={(e) => setSnoozeTime(e.target.value)}
                data-testid="snooze-time-input"
              />
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={handleSnooze}
                disabled={snoozing || !snoozeTime}
              >
                {snoozing ? "…" : "确定"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setSnoozeOpen(false)}
              >
                取消
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}