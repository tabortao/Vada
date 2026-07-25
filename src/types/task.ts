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

/**
 * v2.16.0 T-3064：侧边栏 5 视图任务数量
 *
 * 对应后端 [TaskViewCounts](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/task.rs) 与
 * IPC `task_count_by_view` / RESTful `GET /api/v1/tasks/counts` / MCP `count_tasks`。
 *
 * - `all`    全部未完成任务数（active 类：doing/short_term/long_term）
 * - `today`  今天到期的未完成任务数（本地时区）
 * - `week`   本周（周一到周日）到期的未完成任务数（本地时区）
 * - `inbox`  收件箱中未完成任务数
 * - `doing`  状态为「进行中」的任务数
 */
export interface TaskViewCounts {
  all: number;
  today: number;
  week: number;
  inbox: number;
  doing: number;
}
