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
  estimated_minutes?: number | null;
  is_favorite?: boolean;
  inbox?: boolean;
  tag_ids?: string[];
}

export interface TaskUpdate {
  title?: string;
  project_id?: string | null;
  description?: string | null;
  priority?: number;
  status?: string;
  due_date?: string | null;
  estimated_minutes?: number | null;
  is_favorite?: boolean;
  inbox?: boolean;
  tag_ids?: string[];
}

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
