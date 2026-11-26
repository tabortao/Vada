/**
 * useToday —— 「今天」基准自动跨天刷新（v2.30.9）
 *
 * ## 背景（缺陷）
 * 时间轴视图原先在组件挂载时用 `useMemo(() => new Date(), [])` 取一次当前时间，
 * 之后长期持有快照。应用长时间不关闭（跨天 / 休眠唤醒 / 系统时间或时区变化）后，
 * 日期区仍停留在挂载当天（如 11.4 打开、11.6 仍显示 11.4），只能重启恢复。
 *
 * ## 刷新触发（全部为本地轻量检查，不请求后端）
 * 1. **每分钟轮询**：跨过零点后最多 60 秒内刷新；
 * 2. **窗口重新可见 / 聚焦**（`visibilitychange` / `focus` / `pageshow`）：
 *    休眠唤醒、切换到前台时立即校准，不必等下一次轮询；
 * 3. **时区 / 系统时间变化**：上述回调与轮询都会重新读取本地时间，
 *    本地日期键变化即触发更新。
 *
 * ## 为什么只在「跨天」时更新 state
 * 同一天内多次回调返回同一个 `Date` 实例（React `Object.is` 相等 → 不触发重渲染），
 * 避免每分钟让时间轴整页重算；跨天（或时区变化导致本地日期变化）才推进基准。
 *
 * 调用入口：[TimelineView.tsx](../components/features/tasks/TimelineView.tsx)
 */
import { useEffect, useState } from "react";

/** 轮询间隔：60 秒（跨天后最迟 1 分钟内刷新） */
const TICK_INTERVAL_MS = 60_000;

/**
 * 本地日期键（YYYY-M-D，月份不补零）
 *
 * 用 `getFullYear/getMonth/getDate` 而非 `toISOString`：
 * 后者是 UTC 日期，在东八区凌晨会落到前一天。
 */
function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * 返回当前本地时间基准；当本地日期变化（跨天 / 时区变化）时自动更新。
 *
 * @returns 最近一次检测到的「今天」的 Date（同一天内引用保持不变）
 */
export function useToday(): Date {
  const [today, setToday] = useState<Date>(() => new Date());

  useEffect(() => {
    /** 重新读取本地时间；仅当本地日期键变化时更新 state */
    const sync = () => {
      setToday((prev) => (localDayKey(prev) === localDayKey(new Date()) ? prev : new Date()));
    };

    const timer = window.setInterval(sync, TICK_INTERVAL_MS);

    // 休眠唤醒 / 切换前台 / 页面恢复：立即校准，避免等待下一次轮询
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") sync();
    };
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return today;
}
