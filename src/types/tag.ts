/**
 * 标签类型定义（v2.6.23 T-1075）
 *
 * 与后端 [`db/models/tag.rs`](file:///d:/Code/Rust/Vada/src-tauri/src/db/models/tag.rs) 对齐。
 *
 * 字段说明：
 * - `id / name / color / scope / created_at`：v1.x 起的基础字段
 * - `icon`：emoji 字符串（用户通过 EmojiPicker 选择）
 * - `parent_id`：上级标签 id（一级 = null；二级 = 父标签 id）
 * - `sort_order`：同父下的拖拽顺序
 * - `pinned`：置顶标记
 * - `child_count`：一级标签的子标签数（仅 list 时计算）
 * - `task_count`：标签下未完成任务数（v2.15.0 T-3063，list 时计算，子标签独立统计）
 */

/** 标签名禁用字符（与后端 tag_service::TAG_NAME_FORBIDDEN_CHARS 对齐） */
export const TAG_NAME_FORBIDDEN_CHARS = ['\\', '/', '"', '#', ':', '*', '?', '>', '<', '|', ' '];

export interface Tag {
  id: string;
  name: string;
  color: string;
  scope: string;
  created_at: string;
  /** v2.6.23 T-1075 */
  icon?: string | null;
  parent_id?: string | null;
  sort_order: number;
  pinned: number;
  child_count?: number;
  /**
   * 标签下未完成任务数（v2.15.0 T-3063）
   * - 仅在 list 接口附带
   * - 统计 active 类任务（doing / short_term / long_term）
   * - v2.18.2：一级标签为**聚合值**（自身 + 所有子标签总和）；二级标签为自身独立值
   */
  task_count?: number | null;
}

export interface TagInput {
  name: string;
  color: string;
  scope?: string;
  /** v2.6.23 T-1075：可选，向后兼容 */
  icon?: string | null;
  parent_id?: string | null;
  sort_order?: number | null;
  pinned?: number | null;
}

/** 标签部分更新入参（v2.6.23 T-1075） */
export interface TagUpdate {
  name?: string;
  color?: string;
  /** 双 Option：undefined=不改，null=清空，string=设置 */
  icon?: string | null;
  parent_id?: string | null;
  sort_order?: number;
  pinned?: boolean;
}

/** 拖拽重排入参（v2.6.23 T-1075） */
export interface TagReorderItem {
  id: string;
  sort_order: number;
}
