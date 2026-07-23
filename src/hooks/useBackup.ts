import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type {
  BackupHistoryEntry,
  BackupInfo,
  BackupResult,
  DataDirChangeResult,
  RestoreResult,
} from "@/types/backup";

/**
 * 列出指定目录中的备份 ZIP
 *
 * T-3031 / v2.12.1：已废弃，备份不再写入固定 `${dataDir}/backups` 目录。
 * 改用 [`useBackupHistory`] 获取用户最近备份路径。
 *
 * @deprecated v2.12.1 起，请使用 `useBackupHistory`
 */
export function useBackupList(targetDir: string | undefined) {
  return useQuery({
    queryKey: ["backups", targetDir],
    queryFn: () => call<BackupInfo[]>("backup_list", { targetDir: targetDir! }),
    enabled: !!targetDir,
  });
}

/** T-3031 / v2.12.1：最近备份历史（从 settings.last_backups 读取） */
export function useBackupHistory() {
  return useQuery({
    queryKey: ["backups", "history"],
    queryFn: () => call<BackupHistoryEntry[]>("backup_history", {}),
    staleTime: 5_000,
  });
}

/** T-3031 / v2.12.1：清空最近备份历史 */
export function useClearBackupHistory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call<void>("backup_history_clear", {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backups", "history"] });
    },
  });
}

/** 创建一键备份 */
export function useCreateBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (targetDir: string) =>
      call<BackupResult>("backup_create", { targetDir }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backups"] });
    },
  });
}

/**
 * T-3030 / v2.12.0：备份到用户指定的完整 zip 路径
 *
 * 与 [`useCreateBackup`] 区别：
 * - `useCreateBackup` 接收目录，文件名由后端生成
 * - `useCreateBackupToPath` 接收完整 zip 路径（含 `.zip` 后缀），文件名由前端定
 *
 * 由前端通过 `@tauri-apps/plugin-dialog::save()` 拿到用户选定的完整路径后调用。
 * 成功后会自动刷新最近备份历史。
 */
export function useCreateBackupToPath() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (zipPath: string) =>
      call<BackupResult>("backup_create_to_path", { zipPath }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backups", "history"] });
    },
  });
}

// =====================================================================
// T-3030 / v2.12.0：数据恢复 / 数据目录迁移 / 应用重启
// =====================================================================

/** 从备份 zip 恢复数据（成功后由前端再调 app_restart） */
export function useRestoreBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (zipPath: string) =>
      call<RestoreResult>("backup_restore", { zipPath }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backups", "history"] });
    },
  });
}

/** 修改数据目录（成功后由前端再调 app_restart） */
export function useDataDirChange() {
  return useMutation({
    mutationFn: (newDir: string) =>
      call<DataDirChangeResult>("data_dir_change", { newDir }),
  });
}

/** 重启 Vada 应用（数据恢复 / 目录迁移成功后调用） */
export function useAppRestart() {
  return useMutation({
    mutationFn: () => call<void>("app_restart", {}),
  });
}
