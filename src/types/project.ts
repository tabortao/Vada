export interface Project {
  id: string;
  name: string;
  code: string | null;
  type: string;
  phase: string;
  client: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  notes: string | null;
  folder_path: string;
  color: string | null;
  /** 项目缩略图绝对路径（v2.2.8，可选） */
  thumbnail_path?: string | null;
}

export interface ProjectInput {
  name: string;
  code?: string | null;
  type: string;
  phase: string;
  client?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  notes?: string | null;
  color?: string | null;
  /** 项目缩略图绝对路径（v2.2.8，可选） */
  thumbnail_path?: string | null;
}

export interface ProjectProgress {
  project_id: string;
  total: number;
  completed: number;
  overdue: number;
  in_progress: number;
  completion_rate: number;
}
