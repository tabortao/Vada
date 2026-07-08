/** 能量记录 DTO（与后端 `db/models/energy_record.rs` 对齐） */

export interface EnergyRecord {
  id: string;
  /** 能量值 1-10 */
  energy: number;
  /** 心情标签（可选） */
  mood: string | null;
  /** 备注 */
  note: string | null;
  /** 用户记录时间（ISO-8601） */
  recorded_at: string;
  /** 数据库写入时间 */
  created_at: string;
}

export interface EnergyRecordInput {
  energy: number;
  mood?: string | null;
  note?: string | null;
  recorded_at?: string | null;
}

export interface EnergyFilter {
  since?: string | null;
  until?: string | null;
  limit?: number | null;
}

export interface EnergyStats {
  /** 今日平均能量（保留 1 位小数） */
  today_avg: number;
  /** 今日记录数 */
  today_count: number;
  /** 本周平均能量 */
  week_avg: number;
  /** 本周记录数 */
  week_count: number;
  /** 最近一条记录 */
  latest: EnergyRecord | null;
}

/** 常用心情标签（前端提示） */
export const ENERGY_MOOD_OPTIONS = [
  { value: "focused", label: "专注" },
  { value: "energetic", label: "充沛" },
  { value: "happy", label: "愉悦" },
  { value: "calm", label: "平静" },
  { value: "tired", label: "疲惫" },
  { value: "stressed", label: "焦虑" },
  { value: "low", label: "低落" },
] as const;

/** 能量值 → 颜色（10 档渐变） */
export const ENERGY_COLORS: Record<number, string> = {
  1: "#9CA3AF",
  2: "#9CA3AF",
  3: "#F59E0B",
  4: "#F59E0B",
  5: "#F59E0B",
  6: "#10B981",
  7: "#10B981",
  8: "#10B981",
  9: "#5B5BD6",
  10: "#5B5BD6",
};

/** 能量值 → 中文标签 */
export const ENERGY_LABELS: Record<number, string> = {
  1: "极低",
  2: "很低",
  3: "偏低",
  4: "偏低",
  5: "中等",
  6: "良好",
  7: "良好",
  8: "很好",
  9: "极高",
  10: "巅峰",
};
