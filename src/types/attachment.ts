/** 附件 DTO（与后端 `db/models/attachment.rs` 对齐） */

export interface Attachment {
  id: string;
  task_id: string | null;
  project_id: string;
  file_name: string;
  relative_path: string;
  absolute_path: string;
  file_size: number;
  mime_type: string | null;
  category: string | null;
  added_at: string;
  added_by: string | null;
}

export interface AttachmentUploadInput {
  project_id: string;
  task_id?: string | null;
  source_path: string;
  category?: string | null;
}

/**
 * 二进制附件上传输入（v2.36.0：剪贴板粘贴图片）
 *
 * `data` 为文件字节内容（Tauri IPC 以 `number[]` 传输），
 * 后端会忽略 `file_name` 中的原始名，统一按 `image_<时间戳>.<ext>` 落盘。
 */
export interface AttachmentBytesInput {
  project_id: string;
  task_id?: string | null;
  category?: string | null;
  /** 建议文件名（仅用于推断扩展名） */
  file_name: string;
  /** 文件二进制内容 */
  data: number[];
}

export interface AttachmentFilter {
  project_id?: string | null;
  task_id?: string | null;
  category?: string | null;
}

/** 附件分类（前端展示用，与后端 `AttachmentCategory` 枚举对齐） */
export const ATTACHMENT_CATEGORIES = [
  { value: "memo", label: "备忘录", subdir: "备忘录" },
  { value: "contract", label: "合同附件", subdir: "合同附件" },
  { value: "task", label: "任务附件", subdir: "任务附件" },
  { value: "reference", label: "项目资料", subdir: "资料" },
  { value: "weekly", label: "周报", subdir: "周报" },
  { value: "monthly", label: "月报", subdir: "月报" },
  { value: "note", label: "备注（旧）", subdir: "备注" },
  { value: "review", label: "复盘", subdir: "复盘" },
  { value: "doc", label: "项目文档", subdir: "项目文档" },
  { value: "other", label: "其他", subdir: "其他" },
] as const;

export type AttachmentCategoryValue =
  (typeof ATTACHMENT_CATEGORIES)[number]["value"];

/** 文件大小格式化 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
