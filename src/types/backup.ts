/**
 * 备份相关类型（T-1004 一键备份）
 */

/** 一键备份创建结果 */
export interface BackupResult {
  /** 生成的 ZIP 绝对路径 */
  zip_path: string;
  /** 包含的文件总数（不含目录条目） */
  total_files: number;
  /** ZIP 字节数 */
  total_bytes: number;
  /** 耗时（毫秒） */
  duration_ms: number;
}

/** 备份列表项 */
export interface BackupInfo {
  /** ZIP 绝对路径 */
  path: string;
  /** 文件名（仅显示用） */
  file_name: string;
  /** ZIP 字节数 */
  size_bytes: number;
  /** 创建时间（ISO-8601，本地时区） */
  created_at: string;
}
