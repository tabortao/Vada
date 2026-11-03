/** 任务评论（v2.30.0，与后端 `db/models/task_comment.rs` 对齐） */

export interface TaskComment {
  id: string;
  task_id: string;
  content: string;
  created_at: string;
}

export interface TaskCommentInput {
  task_id: string;
  content: string;
}
