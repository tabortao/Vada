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
  /**
   * 项目下未完成任务数（v2.15.0 T-3063）
   * - 仅在 list 接口附带（单 get 为 null）
   * - 统计 active 类任务（doing / short_term / long_term）
   * - 前端用于卡片 / 侧边栏显示任务数量
   */
  task_count?: number | null;
  /**
   * v2.25.0：手动排序值（同状态组内按升序排列；新建项目 = max(sort_order)+1）
   *
   * 标为可选以兼容旧测试 mock 数据；后端 `model_to_dto` 总是返回该字段。
   * 默认排序：status ASC, sort_order ASC, updated_at DESC
   * 拖拽后由前端 `computeProjectReorderItems` 整体重排为 0,1,2,...
   */
  sort_order?: number;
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

/**
 * v2.25.0：项目批量重排条目（与后端 ProjectReorderItem 对齐）
 *
 * - 前端拖拽后用 `computeProjectReorderItems` 计算整体重排序列
 * - IPC `project_reorder` / RESTful `POST /api/v1/projects/reorder` / CLI `project reorder` / MCP `reorder_projects` 接收
 * - service 在事务内逐条 UPDATE sort_order
 * - 仅对 active 项目重排（已归档项目由 status 字段隔离不参与重排）
 */
export interface ProjectReorderItem {
  id: string;
  sort_order: number;
}
