/**
 * 喝水提醒数据 hooks（v2.32.0 / T-3126）
 *
 * - `useWaterToday`：今日累计（弹窗关闭后 / 设置页展示）
 * - `useWaterRecent`：最近 N 天每日累计（设置页列表）
 * - `useAddWaterLog`：记录一次饮水（成功后刷新两个统计）
 * - `usePreviewWaterReminder`：预览喝水 / 站立卡片
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { call } from "@/lib/tauri";
import { errorMessage } from "@/lib/errors";
import type {
  WaterDailyTotal,
  WaterReminderKind,
  WaterTodaySummary,
} from "@/types/waterReminder";

/** 今日饮水汇总 */
export function useWaterToday() {
  return useQuery({
    queryKey: ["water-today"],
    queryFn: () => call<WaterTodaySummary>("water_summary_today"),
    staleTime: 30_000,
  });
}

/** 最近 N 天每日累计（默认 7 天，按日期倒序） */
export function useWaterRecent(days = 7) {
  return useQuery({
    queryKey: ["water-recent", days],
    queryFn: () => call<WaterDailyTotal[]>("water_summary_recent", { days }),
    staleTime: 30_000,
  });
}

/** 记录一次饮水，成功后刷新今日 / 最近 7 天 */
export function useAddWaterLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (amountMl: number) =>
      call<WaterTodaySummary>("water_log_add", { amountMl }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["water-today"] });
      void qc.invalidateQueries({ queryKey: ["water-recent"] });
    },
    onError: (e) => toast.error(`记录失败：${errorMessage(e)}`),
  });
}

/** 预览卡片（drink / stand） */
export function usePreviewWaterReminder() {
  return useMutation({
    mutationFn: (kind: WaterReminderKind) =>
      call("water_reminder_preview", { kind }),
    onError: (e) => toast.error(`预览失败：${errorMessage(e)}`),
  });
}
