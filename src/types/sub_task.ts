/** 子任务 */
export interface SubTask {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** 子任务创建输入 */
export interface SubTaskInput {
  task_id: string;
  title: string;
}

/** 子任务更新输入 */
export interface SubTaskUpdate {
  title?: string;
  is_completed?: boolean;
  sort_order?: number;
}