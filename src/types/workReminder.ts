/**
 * 上下班作息提醒类型（v2.31.0 / T-3125）
 *
 * 与后端 `src-tauri/src/services/work_reminder_service.rs` 的 `WorkReminderPayload` 对齐。
 * 数据由 Tauri 子窗口 `work-reminder` 通过事件 / 主动拉取双通道获取。
 */

/** 提醒类型：上班鼓励 / 午休 / 下午上班 / 晚间收工 */
export type WorkReminderKind = "morning" | "lunch" | "afternoon" | "evening";

/** 弹窗所需的最小统计（来自工作台 dashboard_stats） */
export interface WorkReminderStats {
  /** 今日待办 */
  today_todo: number;
  /** 今日已完成 */
  today_done: number;
  /** 进行中项目数 */
  active_projects: number;
  /** 逾期任务数 */
  overdue_tasks: number;
}

/** 弹窗数据（后端 → 前端） */
export interface WorkReminderPayload {
  kind: WorkReminderKind;
  /** ISO-8601 触发时间 */
  fired_at: string;
  stats: WorkReminderStats;
  /** v2.32.1：卡片自动关闭秒数（默认 5） */
  auto_close_seconds: number;
}

/**
 * 类型守卫：IPC 数据来自边界，避免 `as` 断言
 *
 * 只校验前端渲染必需的字段形状，统计缺失时按 0 兜底（见 `normalizePayload`）。
 */
export function isWorkReminderKind(v: unknown): v is WorkReminderKind {
  return v === "morning" || v === "lunch" || v === "afternoon" || v === "evening";
}
