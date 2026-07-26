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
  /** v2.18.0：软删除时间戳（NULL = 未删除；非空 = 已进垃圾桶）
   *
   * 标为可选是为了让旧测试 mock 数据（v2.18.0 之前创建）无需修改即可通过类型检查；
   * 后端 `model_to_dto` 总是返回该字段（非 undefined），生产代码可安全使用。
   * 业务判断：`t.deleted_at` truthy 即在垃圾桶（null / undefined 都视为未删除）。 */
  deleted_at?: string | null;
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
  /** v2.19.0：多标签筛选（一级 + 二级展开后传入）。优先于 tag_id。
   *
   * 用途：侧边栏点击一级标签 → 前端展开为 `[primary_id, ...child_ids]` 一次性过滤。
   * 后端 SQL：`id IN (SELECT task_id FROM task_tags WHERE tag_id IN (...))`。
   * 兼容性：CLI / MCP 仍走单值 `tag_id`（原则 12）。 */
  tag_ids?: string[];
  search?: string;
  due_before?: string;
  due_after?: string;
  /** v2.18.0：是否仅查垃圾桶（软删除）任务
   *
   * - `undefined` / `false`：默认仅返回 `deleted_at IS NULL`（向后兼容）
   * - `true`：仅返回 `deleted_at IS NOT NULL`（垃圾桶视图）
   */
  deleted?: boolean;
}

/**
 * v2.16.0 T-3064：侧边栏 5 视图任务数量
 *
 * 对应后端 [TaskViewCounts](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/task.rs) 与
 * IPC `task_count_by_view` / RESTful `GET /api/v1/tasks/counts` / MCP `count_tasks`。
 *
 * - `all`        全部未完成任务数（active 类：doing/short_term/long_term）
 * - `today`      今天到期的未完成任务数（本地时区）
 * - `week`       本周（周一到周日）到期的未完成任务数（本地时区）
 * - `inbox`      收件箱中未完成任务数
 * - `doing`      状态为「进行中」的任务数
 * - `completed`  v2.18.0：已完成任务数（status='done' 且 deleted_at IS NULL）
 * - `trashed`    v2.18.0：垃圾桶中的任务数（deleted_at IS NOT NULL）
 */
export interface TaskViewCounts {
  all: number;
  today: number;
  week: number;
  inbox: number;
  doing: number;
  /** v2.18.0：已完成任务数（status='done' 且 deleted_at IS NULL） */
  completed: number;
  /** v2.18.0：垃圾桶中的任务数（deleted_at IS NOT NULL） */
  trashed: number;
}
