/** 项目备注 DTO（与后端 `db/models/project_note.rs` 对齐） */

export interface ProjectNote {
  id: string;
  project_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectNoteInput {
  project_id: string;
  content: string;
}

export interface ProjectNoteFilter {
  project_id?: string | null;
}
