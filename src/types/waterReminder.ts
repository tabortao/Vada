/**
 * 喝水 / 站立提醒类型（v2.32.0 / T-3126）
 *
 * 与后端 `src-tauri/src/db/models/water_log.rs` 对齐。
 * 弹窗数据由 Tauri 子窗口 `water-reminder` 通过事件 + 主动拉取双通道获取。
 */

/** 提醒类型：喝水 / 站立活动 */
export type WaterReminderKind = "drink" | "stand";

/** 弹窗数据（后端 → 前端） */
export interface WaterReminderPayload {
  kind: WaterReminderKind;
  /** ISO-8601 触发时间 */
  fired_at: string;
  /** drink：建议饮水量；stand：最近一杯的实际水量 */
  amount_ml: number;
  /** 今日累计饮水（本次记录之前） */
  today_total_ml: number;
  /** 今日饮水杯数 */
  today_cups: number;
  /** 站立提醒的延迟分钟数（仅 stand 有意义） */
  stand_delay_minutes: number;
  /** v2.32.1：卡片自动关闭秒数（喝水 / 站立分别配置，默认 10） */
  auto_close_seconds: number;
}

/** 单条饮水记录 */
export interface WaterLog {
  id: string;
  amount_ml: number;
  logged_at: string;
}

/** 今日饮水汇总 */
export interface WaterTodaySummary {
  /** 本地日期 YYYY-MM-DD */
  date: string;
  total_ml: number;
  cups: number;
  logs: WaterLog[];
}

/** 单日累计（最近 N 天列表） */
export interface WaterDailyTotal {
  /** 本地日期 YYYY-MM-DD */
  date: string;
  total_ml: number;
}

/** 类型守卫：IPC 边界校验，避免 `as` 断言 */
export function isWaterReminderKind(v: unknown): v is WaterReminderKind {
  return v === "drink" || v === "stand";
}
