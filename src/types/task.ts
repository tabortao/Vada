export interface Task {
  id: string;
  project_id: string | null;
  title: string;
  description: string | null;
  priority: number;
  status: string;
  due_date: string | null;
  started_at: string | null;
  completed_at: string | null;
  estimated_minutes: number | null;
  actual_minutes: number | null;
  is_favorite: boolean;
  inbox: boolean;
  created_at: string;
  updated_at: string;
  tag_ids: string[];
}

export interface TaskInput {
  title: string;
  project_id?: string | null;
  description?: string | null;
  priority?: number;
  due_date?: string | null;
  /** 开始时间：不传则后端默认为创建时间 */
  started_at?: string | null;
  estimated_minutes?: number | null;
  is_favorite?: boolean;
  inbox?: boolean;
  tag_ids?: string[];
  /** 状态：仅编辑时传（新建固定 todo，后端 create 忽略此字段） */
  status?: string;
}

export interface TaskUpdate {
  title?: string;
  project_id?: string | null;
  description?: string | null;
  priority?: number;
  status?: string;
  due_date?: string | null;
  started_at?: string | null;
  estimated_minutes?: number | null;
  is_favorite?: boolean;
  inbox?: boolean;
  tag_ids?: string[];
}

/** 任务状态枚举（与后端 TaskStatus 对齐） */
export type TaskStatus = "todo" | "doing" | "done" | "cancelled";

/** 所有合法任务状态值 */
export const TASK_STATUS_VALUES: TaskStatus[] = ["todo", "doing", "done", "cancelled"];

export interface TaskFilter {
  project_id?: string;
  status?: string;
  priority?: number;
  inbox?: boolean;
  tag_id?: string;
  search?: string;
  due_before?: string;
  due_after?: string;
}
