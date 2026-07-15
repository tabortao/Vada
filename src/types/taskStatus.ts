/**
 * 任务状态字典类型（T-1071，v2.6.20）
 *
 * 后端 `task_statuses` 表对应：
 * - `value`：稳定标识，task.status 字段实际存储的值
 * - `label`：中文显示名（用户可改）
 * - `icon`：emoji 字符 或 "lucide:xxx" 命名空间
 * - `color`：CSS 颜色字符串（hex / rgb / hsl）
 * - `kind`：active=进行中类 / completed=完成类 / cancelled=取消类
 * - `is_system`：true=系统内置（不可删），false=用户自定义
 *
 * 设计：
 * - 提供 `useTaskStatusOptions()` hook 在需要的组件中按需加载
 * - 旧代码用到的 `TASK_STATUS_LABELS` / `TASK_STATUS_COLORS` /
 *   `TASK_STATUS_ICONS` 改为 fallback 表（动态值缺失时使用）
 * - 业务侧用 `useTaskStatusByValue(value)` 取单个状态
 */

export type TaskStatusKind = "active" | "completed" | "cancelled";

/** 任务状态 DTO（与后端对齐） */
export interface TaskStatus {
  id: string;
  value: string;
  label: string;
  /** 图标：emoji 字符（如 ⏳）或 "lucide:xxx" 命名空间（如 "lucide:check"） */
  icon: string | null;
  /** 颜色：hex (#5B5BD6) 或 rgb(...) / hsl(...) 等 CSS color */
  color: string;
  kind: TaskStatusKind;
  sort_order: number;
  is_system: boolean;
  created_at: string;
}

/** 任务状态输入（创建 / 更新） */
export interface TaskStatusInput {
  id?: string | null;
  value: string;
  label: string;
  icon?: string | null;
  color: string;
  kind: TaskStatusKind;
  sort_order?: number | null;
}
