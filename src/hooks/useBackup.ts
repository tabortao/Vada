import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { BackupInfo, BackupResult } from "@/types/backup";

/** 列出指定目录中的备份 ZIP */
export function useBackupList(targetDir: string | undefined) {
  return useQuery({
    queryKey: ["backups", targetDir],
    queryFn: () => call<BackupInfo[]>("backup_list", { targetDir: targetDir! }),
    enabled: !!targetDir,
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
