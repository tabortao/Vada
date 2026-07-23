/**
 * 备份相关类型（T-1004 一键备份 + T-3030 / v2.12.0 完整备份/恢复）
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

// =====================================================================
// T-3031 / v2.12.1：最近备份历史
// =====================================================================

/**
 * 单条备份历史记录（settings.last_backups 元素）
 *
 * 数据来源：
 * - 用户在「立即备份」选定路径成功备份后，由后端写入 settings.last_backups
 * - 最多保留 20 条；同 path 视为同一条记录（更新字段）
 *
 * 与 BackupInfo 的差异：
 * - BackupInfo 是「扫描目录得到」（旧版）
 * - BackupHistoryEntry 是「记录用户选择」（T-3031）
 */
export interface BackupHistoryEntry {
  /** ZIP 绝对路径（用户选定） */
  path: string;
  /** 文件名（仅展示用） */
  file_name: string;
  /** ZIP 字节数 */
  size_bytes: number;
  /** 创建时间（ISO-8601） */
  created_at: string;
  /** 包含的文件总数 */
  total_files: number;
}

// =====================================================================
// T-3030 / v2.12.0：数据恢复
// =====================================================================

/** 数据恢复结果（后端 backup_restore 返回） */
export interface RestoreResult {
  /** 解压出的文件总数 */
  extracted_files: number;
  /** 耗时（毫秒） */
  duration_ms: number;
  /** 恢复后的目标目录（data_dir 绝对路径） */
  target_dir: string;
}

// =====================================================================
// T-3030 / v2.12.0：数据目录迁移
// =====================================================================

/** 数据目录迁移结果（后端 data_dir_change 返回） */
export interface DataDirChangeResult {
  /** 复制的文件数 */
  copied_files: number;
  /** 耗时（毫秒） */
  duration_ms: number;
  /** 新目录路径（绝对路径） */
  new_dir: string;
}

