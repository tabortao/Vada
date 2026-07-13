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
  /**
   * v2.6.4 / 任务 41-18：应用图标 data URL
   * （src-tauri/icons/32x32.png 的 base64，编译期嵌入 Rust）
   * 前端直接用于 `<img src>`，无需文件路径解析，dev / production 一致
   *
   * v2.6.7 起主弹窗改用 Lucide Bell SVG，本字段保留向后兼容但**主弹窗不再使用**。
   * SnoozePopup 也不使用本字段。
   */
  app_icon_data_url: string;
}

/**
 * v2.6.8 / 任务 41-22：稍后提醒弹窗接收的数据
 * 由后端 reminder_show_snooze 命令通过 emit_to(SNOOZE_POPUP_LABEL, "snooze:popup-data") 推送
 */
export interface SnoozeInput {
  task_id: string;
  sub_task_id: string | null;
}

/** 稍后提醒预设选项（v2.6.2 / 任务 41-16：滴答清单风格 6 选项） */
export const SNOOZE_OPTIONS = [
  { label: "5 分钟后", minutes: 5 },
  { label: "15 分钟后", minutes: 15 },
  { label: "30 分钟后", minutes: 30 },
  { label: "1 小时后", minutes: 60 },
] as const;

/** 稍后提醒预设（任务 41-16）：对应滴答清单 6 个延迟选项 */
export type SnoozePresetId =
  | "15min"
  | "30min"
  | "1h"
  | "3h"
  | "tomorrow-morning"
  | "tomorrow";

/** 单个预设项 */
export interface SnoozePreset {
  /** 预设唯一 id（用于测试 data-testid 与回调） */
  id: SnoozePresetId;
  /** 显示文本 */
  label: string;
  /**
   * 计算从当前时刻起，到下次提醒时间的分钟数。
   * 返回值会传入后端 `reminder_snooze.delay_minutes`。
   *
   * - 15min/30min/1h/3h：直接 +N 分钟
   * - tomorrow-morning：明天 09:00
   * - tomorrow：明天同一时间
   */
  computeDelayMinutes: (now: Date) => number;
}

/** 6 个预设（顺序决定菜单展示顺序） */
export const SNOOZE_PRESETS: readonly SnoozePreset[] = [
  {
    id: "15min",
    label: "15 分钟",
    computeDelayMinutes: () => 15,
  },
  {
    id: "30min",
    label: "30 分钟",
    computeDelayMinutes: () => 30,
  },
  {
    id: "1h",
    label: "1 小时",
    computeDelayMinutes: () => 60,
  },
  {
    id: "3h",
    label: "3 小时",
    computeDelayMinutes: () => 180,
  },
  {
    id: "tomorrow-morning",
    label: "明天上午",
    computeDelayMinutes: (now: Date) => {
      // 明天 09:00
      const target = new Date(now);
      target.setDate(target.getDate() + 1);
      target.setHours(9, 0, 0, 0);
      return Math.max(1, Math.round((target.getTime() - now.getTime()) / 60000));
    },
  },
  {
    id: "tomorrow",
    label: "明天",
    computeDelayMinutes: (now: Date) => {
      // 明天同一时间
      const target = new Date(now);
      target.setDate(target.getDate() + 1);
      return Math.max(1, Math.round((target.getTime() - now.getTime()) / 60000));
    },
  },
] as const;