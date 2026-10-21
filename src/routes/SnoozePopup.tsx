/**
 * 稍后提醒弹出窗口（Tauri 自绘子窗口，v2.6.8 / 任务 41-22）
 *
 * 风格：参考滴答清单的极简设计 + 自绘标题栏 + 圆角透明背景。
 *
 * 关键设计（v2.6.8）：
 * - **独立 Tauri 子窗口**：v2.6.7 的浮动菜单在主弹窗 300×150 内嵌浮层 → 受限于
 *   主弹窗尺寸 + webview 裁剪，6 个预设中只能显示 1 个「明天」。v2.6.8 改为**独立窗口**，
 *   自适应高度（6 个选项 + 顶部关闭按钮），不被主弹窗尺寸拦截
 * - **圆角 + 透明背景**：与主弹窗（`reminder-popup-window`）同样的圆角策略，
 *   通过 `snooze-popup-window` class 让 html/body 背景透明 → 整个 Tauri 子窗口呈圆角卡片
 * - **右上角自定义关闭按钮**：v2.6.7 的浮层菜单有「返回」按钮（因为在主弹窗内），
 *   v2.6.8 独立窗口不需要「返回」按钮，**只有右上角 X 关闭**
 * - **6 个预设完整显示**：15 分钟、30 分钟、1 小时、3 小时、明天上午、明天
 * - **v2.6.10 / 任务 41-24 定位最终修正**：
 *   - 弹窗宽度 = 主弹窗「稍后提醒」按钮宽度 = 137px（v2.6.8 是 200px）
 *   - x 与「稍后提醒」按钮左边缘对齐（snooze 弹窗与按钮同列）
 *   - y：snooze 弹窗底部紧贴「稍后提醒」按钮顶部（无间距）
 *   位置由后端 `reminder_show_snooze` 计算（src-tauri/src/commands/reminder.rs）
 *
 * 布局：
 * ┌──────────────────┐
 * │ 15 分钟      [X] │  ← 顶部：选项1 + 右上角 X 关闭按钮
 * │ 30 分钟          │
 * │ 1 小时           │
 * │ 3 小时           │
 * │ 明天上午         │
 * │ 明天             │
 * └──────────────────┘
 *                ↑ 整个 137×232 弹窗位于主弹窗「稍后提醒」按钮正上方
 *                底部紧贴按钮顶部（无间距）
 */

import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { X as XIcon } from "lucide-react";
import { call } from "@/lib/tauri";
import {
  SNOOZE_PRESETS,
  type SnoozeInput,
  type SnoozePreset,
} from "@/types/reminder";

/** 窗口宽度（v2.6.10 / 任务 41-24：与后端 SNOOZE_POPUP_WIDTH 保持一致，137px = 「稍后提醒」按钮宽度） */
const POPUP_WIDTH = 137;
/** 每个选项行高度（h-9 = 36px） */
const OPTION_HEIGHT = 36;
/** 顶部 padding */
const TOP_PADDING = 8;
/** 窗口高度 = padding + 6 个选项 + 底部 padding */
const POPUP_HEIGHT = TOP_PADDING * 2 + OPTION_HEIGHT * SNOOZE_PRESETS.length;

/** v2.6.8：html 根元素 class，让 CSS 把 body 变透明 → 整个窗口呈圆角 */
const HTML_CLASS = "snooze-popup-window";

export function SnoozePopup() {
  const [data, setData] = useState<SnoozeInput | null>(null);
  const [snoozing, setSnoozing] = useState(false);

  // v2.6.8：挂载时给 html 根元素加 class，CSS 让 body 变透明 → 整个窗口呈圆角
  useEffect(() => {
    document.documentElement.classList.add(HTML_CLASS);
    return () => {
      document.documentElement.classList.remove(HTML_CLASS);
    };
  }, []);

  // 接收 task_id + sub_task_id：事件 + 主动拉取双通道（v2.28.6）
  // 避免后端 emit 早于 listen 注册时数据丢失，窗口卡在「加载中…」。
  useEffect(() => {
    let disposed = false;
    const unlisten = listen<SnoozeInput>("snooze:popup-data", (e) => {
      if (!disposed) setData(e.payload);
    });
    void call<SnoozeInput | null>("snooze_popup_data")
      .then((pending) => {
        if (!disposed && pending) setData(pending);
      })
      .catch((e) => {
        console.warn("[snooze-popup] 拉取稍后提醒数据失败:", e);
      });
    return () => {
      disposed = true;
      void unlisten.then((u) => u());
    };
  }, []);

  /**
   * 关闭 SnoozePopup（**不关闭主弹窗**）
   * v2.6.9 / 任务 41-23：X 按钮改为只关闭 snooze 弹窗，
   * 让用户可以继续在主弹窗操作（完成 / 重新打开稍后提醒 / 关闭主弹窗）
   */
  const handleClose = async () => {
    try {
      await call("reminder_dismiss_snooze_only");
    } catch {
      /* noop */
    }
  };

  /** 选中预设 → 触发 reminder_snooze + 关闭所有窗口（snooze + 主弹窗） */
  const handleSelect = async (preset: SnoozePreset) => {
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
      console.error("[snooze-popup] 稍后提醒失败:", e);
    } finally {
      try {
        // 选中预设后：关闭 SnoozePopup + ReminderPopup 两个窗口
        await call("reminder_dismiss_snooze");
      } catch {
        /* noop */
      }
      setSnoozing(false);
    }
  };

  if (!data) {
    return (
      <div
        data-testid="snooze-loading"
        className="flex h-screen w-screen items-center justify-center rounded-[14px] bg-card/95"
      >
        <div className="text-sm text-muted-foreground">加载中…</div>
      </div>
    );
  }

  return (
    <div
      className="flex h-screen w-screen items-stretch p-0"
      data-testid="snooze-popup"
    >
      <div className="relative flex w-full flex-col gap-0 overflow-hidden rounded-[14px] bg-popover shadow-lg">
        {/* 顶部第一个选项行 + 右上角 X 关闭按钮（叠加在第一个选项上） */}
        <div className="relative flex flex-col p-1">
          {SNOOZE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`snooze-option-${preset.id}`}
              onClick={() => handleSelect(preset)}
              disabled={snoozing}
              className="h-9 w-full rounded-md text-left text-sm hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
            >
              <span className="px-3">
                {preset.label}
              </span>
            </button>
          ))}
        </div>
        {/* 右上角 X 关闭按钮（绝对定位，浮在第一个选项右侧） */}
        <button
          type="button"
          data-testid="snooze-close-btn"
          onClick={handleClose}
          className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground/60 hover:bg-accent hover:text-muted-foreground"
          aria-label="关闭"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
