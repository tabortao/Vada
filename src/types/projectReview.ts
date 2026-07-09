/** 项目复盘 DTO（与后端 `db/models/project_review.rs` 对齐） */

export interface ProjectReview {
  id: string;
  project_id: string;
  title: string;
  content: string;
  mood: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectReviewInput {
  project_id: string;
  title: string;
  content: string;
  mood?: string | null;
}

export interface ProjectReviewFilter {
  project_id?: string | null;
}

/** 复盘心情标签（复用全局复盘的 MOOD_OPTIONS 风格） */
export const REVIEW_MOOD_OPTIONS = [
  { value: "great", label: "极佳", color: "text-emerald-600" },
  { value: "good", label: "良好", color: "text-green-600" },
  { value: "steady", label: "平稳", color: "text-blue-600" },
  { value: "tired", label: "疲惫", color: "text-amber-600" },
  { value: "low", label: "低迷", color: "text-rose-600" },
] as const;

export type ReviewMoodValue = (typeof REVIEW_MOOD_OPTIONS)[number]["value"];

export const REVIEW_MOOD_LABELS: Record<string, string> = Object.fromEntries(
  REVIEW_MOOD_OPTIONS.map((m) => [m.value, m.label]),
);
