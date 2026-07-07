export interface DashboardStats {
  active_projects: number;
  today_todo: number;
  today_done: number;
  overdue_tasks: number;
  week_done: number;
  project_summaries: ProjectSummary[];
  today_todo_list: TaskListItem[];
  recent_activities: ActivityItem[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  phase: string;
  project_type: string;
  progress: ProjectProgressInfo;
  todo_count: number;
  overdue_count: number;
  week_task_count: number;
  end_date: string | null;
}

export interface ProjectProgressInfo {
  total: number;
  completed: number;
  completion_rate: number;
}

export interface TaskListItem {
  id: string;
  title: string;
  project_id: string | null;
  project_name: string | null;
  due_date: string | null;
  priority: number;
  status: string;
}

export interface ActivityItem {
  id: string;
  title: string;
  project_id: string | null;
  project_name: string | null;
  kind: string;
  at: string;
}
