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
  /** v2.20.0：手动排序值（同组内按升序排列；新建任务 = 同组 MAX+1）
   *
   * 标为可选以兼容旧测试 mock 数据；后端 `model_to_dto` 总是返回该字段。
   * 默认排序（manual）按 sort_order ASC，拖拽后由前端 `computeTaskReorderItems` 整体重排。 */
  sort_order?: number;
  /** v2.30.7：任务进度（0-100）
   *
   * 标为可选以兼容旧测试 mock 数据；后端 `model_to_dto` 总是返回该字段。
   * 详情「工作区」进度条读取 / 写入（task_update 的 progress 字段，服务端 clamp 0-100）。 */
  progress?: number;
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
  /** v2.20.0：手动排序值（拖拽走 task_reorder 批量；单条 update 也支持） */
  sort_order?: number;
  /** v2.30.7：任务进度（0-100；详情进度条写入，服务端 clamp） */
  progress?: number;
}

/** v2.20.0：任务批量重排条目（与后端 TaskReorderItem 对齐）
 *
 * - 前端拖拽后用 `computeTaskReorderItems` 计算整体重排序列
 * - IPC `task_reorder` / RESTful `POST /api/v1/tasks/reorder` 接收
 * - service 在事务内逐条 UPDATE sort_order */
export interface TaskReorderItem {
  id: string;
  sort_order: number;
}

/**
 * v2.33.0：AI 智能解析创建任务入参（与后端 `quick_add_ai_process` 对齐）
 *
 * 后端会立即创建任务，并在后台调用 AI 解析标题 / 时间 / 项目，再自动更新任务与提醒。
 */
export interface AiProcessInput {
  text: string;
  project_id: string | null;
  priority: number;
  tag_ids: string[];
}

/** v2.33.0：AI 智能解析创建任务返回值 */
export interface AiProcessResult {
  task_id: string;
  ai_dispatched: boolean;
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
