/** 专注会话 DTO（与后端 `db/models/focus_session.rs` 对齐） */

export interface FocusSession {
  id: string;
  task_id: string;
  project_id: string;
  started_at: string;
  ended_at: string | null;
  duration_min: number;
  mode: string | null;
  interrupted: boolean;
  interrupt_reason: string | null;
  note: string | null;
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
