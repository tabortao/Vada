/** 专注会话 DTO（与后端 `db/models/focus_session.rs` 对齐） */

export interface FocusSession {
  id: string;
  task_id: string;
  /** 项目 ID（v2.0.0：可空，收件箱任务专注时为 null） */
  project_id: string | null;
  started_at: string;
  ended_at: string | null;
  duration_min: number;
  mode: string | null;
  interrupted: boolean;
  interrupt_reason: string | null;
  note: string | null;
  /** 当前段暂停时间戳（v1.5.0，null = 未暂停） */
  paused_at?: string | null;
  /** 累计已经历的暂停时长（秒，v1.5.0） */
  paused_total_seconds?: number;
}

export interface FocusStartInput {
  task_id: string;
  mode?: string | null;
}

export interface FocusStopInput {
  id: string;
  interrupted?: boolean;
  interrupt_reason?: string | null;
  note?: string | null;
  /** 实际专注秒数（v2.0.0：番茄钟模式 = 倒计时总长 - 剩余秒） */
  duration_seconds?: number | null;
}

export interface FocusFilter {
  task_id?: string | null;
  project_id?: string | null;
  active?: boolean | null;
  since?: string | null;
  until?: string | null;
  limit?: number | null;
}

export interface FocusStats {
  today_total_min: number;
  today_session_count: number;
  week_total_min: number;
  week_session_count: number;
  current_session: FocusSession | null;
}

/** 专注模式：番茄钟（25 分钟） / 自由计时 */
export type FocusMode = "pomodoro" | "free";

/** 番茄钟默认时长（分钟） */
export const POMODORO_MINUTES = 25;
