/**
 * 复盘相关类型定义（M3-B）
 */

/** 复盘类型 */
export type ReviewType = "daily" | "weekly" | "monthly" | "yearly";

/** 复盘类型中文标签 */
export const REVIEW_TYPE_LABELS: Record<ReviewType, string> = {
  daily: "日复盘",
  weekly: "周复盘",
  monthly: "月复盘",
  yearly: "年复盘",
};

/** 复盘记录 DTO */
export interface Review {
  id: string;
  review_type: ReviewType | string;
  period_key: string;
  period_start: string;
  period_end: string;
  completed_tasks?: number | null;
  total_minutes?: number | null;
  energy_avg?: number | null;
  mood?: string | null;
  notes?: string | null;
  ai_summary?: string | null;
  created_at: string;
  updated_at?: string | null;
}

/** 创建 / 更新复盘输入 */
export interface ReviewInput {
  review_type: ReviewType | string;
  period_key: string;
  period_start: string;
  period_end: string;
  completed_tasks?: number | null;
  total_minutes?: number | null;
  energy_avg?: number | null;
  mood?: string | null;
  notes?: string | null;
  ai_summary?: string | null;
}

/** 复盘查询过滤 */
export interface ReviewFilter {
  review_type?: ReviewType | string | null;
  /** 起始 period_key 包含过滤（>=） */
  since?: string | null;
  /** 结束 period_key 包含过滤（<=） */
  until?: string | null;
  limit?: number | null;
}

/** 复盘自动统计 */
export interface ReviewStats {
  completed_tasks: number;
  total_minutes: number;
  energy_avg: number;
}

/** 心情标签候选 */
export const MOOD_OPTIONS = [
  { value: "great", label: "极佳", color: "text-emerald-600" },
  { value: "good", label: "良好", color: "text-green-600" },
  { value: "steady", label: "平稳", color: "text-blue-600" },
  { value: "tired", label: "疲惫", color: "text-amber-600" },
  { value: "low", label: "低迷", color: "text-rose-600" },
] as const;

export type MoodValue = (typeof MOOD_OPTIONS)[number]["value"];

export const MOOD_LABELS: Record<string, string> = Object.fromEntries(
  MOOD_OPTIONS.map((m) => [m.value, m.label]),
);
