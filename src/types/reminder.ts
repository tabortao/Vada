/** 任务提醒 */
export interface TaskReminder {
  id: string;
  task_id: string;
  remind_at: string;
  sub_task_id?: string | null;
  created_at: string;
  updated_at: string;
}

/** 设置提醒输入 */
export interface ReminderInput {
  task_id: string;
  remind_at: string; // ISO-8601
  sub_task_id?: string;
}

/** 稍后提醒输入 */
export interface ReminderSnoozeInput {
  task_id: string;
  delay_minutes: number;
  sub_task_id?: string;
}

/** 到期提醒数据 */
export interface DueReminder {
  task_id: string;
  task_title: string;
  remind_at: string;
  sub_task_id?: string | null;
  sub_task_title?: string | null;
}

/** 稍后提醒预设选项 */
export const SNOOZE_OPTIONS = [
  { label: "5 分钟后", minutes: 5 },
  { label: "15 分钟后", minutes: 15 },
  { label: "30 分钟后", minutes: 30 },
  { label: "1 小时后", minutes: 60 },
] as const;