/**
 * 任务进展记录（v2.30.7）
 *
 * 对应后端 `src-tauri/src/db/models/task_progress_log.rs` 与表 `task_progress_logs`。
 * 用途：任务详情「工作区 → 活动时间线」展示 / 编辑 / 删除每天记录的进展文本。
 */

export interface TaskProgressLog {
  id: string;
  task_id: string;
  content: string;
  /** v2.30.7：写下这条进展时的任务进度（0-100），活动时间线旁展示 */
  progress: number;
  created_at: string;
  updated_at: string;
}

export interface TaskProgressLogInput {
  task_id: string;
  content: string;
  /** 记录时的任务进度（0-100；服务端 clamp 越界值） */
  progress: number;
}
