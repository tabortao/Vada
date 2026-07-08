import { useEffect, useMemo } from "react";
import { Database, FolderOpen, FolderSearch, Loader2, RotateCw, X } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import { useBackupList, useCreateBackup } from "@/hooks/useBackup";

interface Props {
  /** Vada 数据目录（备份默认输出到 `${dataDir}/backups`） */
  dataDir?: string;
  /** 用户自定义的备份目录（v1.5.0：可独立于 dataDir 单独配置） */
  backupDirOverride?: string | null;
  /** 通知设置层保存新的备份目录 */
  onBackupDirChange?: (path: string | null) => void;
  /** 暴露「打开备份目录」回调（由 settings 调用 shell:open） */
  onOpenBackupsDir?: (path: string) => void;
}

/** 字节数转可读字符串（"1.2 MB"） */
function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/**
 * 一键备份面板（T-1004 / v1.5.0 升级）
 *
 * - 备份目录优先级：`backupDirOverride` > `${dataDir}/backups`
 * - 「选择」按钮 → 调 Tauri `open({ directory: true })` → `onBackupDirChange`
 * - 「恢复默认」按钮 → 清空自定义，回到 `${dataDir}/backups`
 * - 点击「立即备份」→ 调用 `backup_create` → 刷新列表
 * - 列表显示文件名 + 字节数 + 创建时间，最新在前
 */
export function BackupPanel({
  dataDir,
  backupDirOverride,
  onBackupDirChange,
  onOpenBackupsDir,
}: Props) {
  // 实际生效的备份目录
  const targetDir = useMemo(() => {
    if (backupDirOverride && backupDirOverride.trim()) return backupDirOverride;
    if (!dataDir) return undefined;
    return `${dataDir.replace(/[/\\]+$/, "")}/backups`;
  }, [backupDirOverride, dataDir]);

  // 标记是否使用了自定义目录
  const isCustom = !!(backupDirOverride && backupDirOverride.trim());

  const list = useBackupList(targetDir);
  const create = useCreateBackup();
  const creating = create.isPending;
  const last = create.data;

  const handleCreate = async () => {
    if (!targetDir) return;
    try {
      await create.mutateAsync(targetDir);
    } catch (e) {
      // mutateAsync 抛错，错误信息显示在按钮旁
      console.error("备份失败:", e);
    }
  };

  // 让列表在 targetDir 变化时自动刷新（TanStack Query 的 queryKey 已包含 targetDir）
  useEffect(() => {
    void list.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetDir]);

  return (
    <section className="space-y-4" data-testid="backup-panel">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-medium text-foreground">数据备份</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            将数据库与所有项目附件打包为 ZIP，便于迁移或存档。
          </p>
        </div>
        <Button
          onClick={handleCreate}
          disabled={!targetDir || creating}
          data-testid="backup-create-btn"
        >
          {creating ? (
            <>
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              备份中…
            </>
          ) : (
            <>
              <Database className="mr-1 h-4 w-4" />
              立即备份
            </>
          )}
        </Button>
      </div>

      {/* 备份路径 + 修改 / 打开 / 恢复默认 */}
      <div className="space-y-2">
        <div
          className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs"
          data-testid="backup-target-dir"
        >
          <code className="min-w-0 flex-1 truncate text-foreground/80">
            {targetDir ?? "（未配置数据目录）"}
          </code>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                try {
                  const picked = await openDialog({ directory: true, multiple: false });
                  if (typeof picked === "string" && picked) {
                    onBackupDirChange?.(picked);
                  }
                } catch {
                  // ignore
                }
              }}
              className="h-7 px-2"
              data-testid="backup-pick-dir-btn"
              title="选择备份目录"
            >
              <FolderSearch className="mr-1 h-3.5 w-3.5" />
              选择
            </Button>
            {onOpenBackupsDir && targetDir && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenBackupsDir(targetDir)}
                className="h-7 px-2"
                data-testid="backup-open-dir-btn"
                title="在文件管理器中打开"
              >
                <FolderOpen className="mr-1 h-3.5 w-3.5" />
                打开
              </Button>
            )}
          </div>
        </div>
        {isCustom && onBackupDirChange && (
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>当前使用自定义目录</span>
            <button
              type="button"
              onClick={() => onBackupDirChange(null)}
              className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 hover:bg-secondary/60 hover:text-foreground"
              data-testid="backup-reset-dir-btn"
              title="恢复为默认目录（${dataDir}/backups）"
            >
              <X className="h-3 w-3" />
              恢复默认
            </button>
          </div>
        )}
      </div>

      {/* 最近一次备份反馈 */}
      {last && (
        <div
          className="rounded-md border border-emerald-300/40 bg-emerald-50/40 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
          data-testid="backup-last-result"
        >
          ✓ 已生成 <code className="font-mono">{last.zip_path.split(/[\\/]/).pop()}</code>（{last.total_files} 个文件 · {formatBytes(last.total_bytes)} · {last.duration_ms} ms）
        </div>
      )}
      {create.isError && (
        <div
          className="rounded-md border border-red-300/40 bg-red-50/40 px-3 py-2 text-xs text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
          data-testid="backup-error"
        >
          ✗ 备份失败：{String((create.error as Error)?.message ?? create.error)}
        </div>
      )}

      {/* 备份历史列表 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-medium text-muted-foreground">
            历史备份
          </h4>
          {list.isFetching && (
            <RotateCw className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
          )}
        </div>

        {list.isLoading && (
          <div className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
            加载中…
          </div>
        )}

        {list.data && list.data.length === 0 && (
          <div
            className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground"
            data-testid="backup-empty"
          >
            暂无备份。点击「立即备份」生成第一个。
          </div>
        )}

        {list.data && list.data.length > 0 && (
          <ul
            className="divide-y divide-border rounded-md border border-border"
            data-testid="backup-list"
          >
            {list.data.map((b) => (
              <li
                key={b.path}
                className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                data-testid="backup-item"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-foreground/80">
                    {b.file_name}
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted-foreground">
                    {b.created_at}
                  </div>
                </div>
                <div className="shrink-0 text-muted-foreground tabular-nums">
                  {formatBytes(b.size_bytes)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
