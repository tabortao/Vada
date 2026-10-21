/** 项目文档 DTO（与后端 `db/models/project_doc.rs` 对齐） */

export interface ProjectDocSummary {
  id: string;
  project_id: string;
  parent_id: string | null;
  title: string;
  sort_order: number;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectDoc extends ProjectDocSummary {
  content: string;
}

export interface ProjectDocCreateInput {
  project_id: string;
  parent_id?: string | null;
  title?: string | null;
}

export interface ProjectDocUpdateInput {
  title: string;
  content: string;
  /** 客户端读取到的版本号；不一致时后端返回「版本冲突」 */
  base_version?: number | null;
  /** true = 本次保存额外生成版本快照 */
  snapshot?: boolean;
  /** true = 忽略版本冲突强制覆盖 */
  force?: boolean;
}

export interface ProjectDocReorderInput {
  project_id: string;
  parent_id?: string | null;
  ordered_ids: string[];
}

export interface ProjectDocVersion {
  id: string;
  doc_id: string;
  version: number;
  title: string;
  content_length: number;
  created_at: string;
}

export interface ProjectDocVersionDetail {
  id: string;
  doc_id: string;
  version: number;
  title: string;
  content: string;
  created_at: string;
}

export interface DocTaskLink {
  task_id: string;
  title: string;
  status: string;
  priority: number;
}

export interface TaskDocLink {
  doc_id: string;
  title: string;
  project_id: string;
  updated_at: string;
}
