/**
 * 一键备份面板（T-3031 / v2.12.1 重构）
 *
 * ## 备份流程
 * 1. 用户点击「立即备份」
 * 2. 弹 useConfirm 二次确认（提示备份范围 + 等待说明）
 * 3. 用户点「选择备份位置」→ 调 `@tauri-apps/plugin-dialog::save({ defaultPath, filters })`
 * 4. 用户选路径 → 调 `backup_create_to_path(zipPath)` IPC 命令
 * 5. 后端返回 BackupResult + 自动写入 settings.last_backups
 * 6. 前端 invalidate `["backups", "history"]` 拉取最新历史
 *
 * ## 历史列表（T-3031 / v2.12.1 变更）
 * - 不再扫描 `${dataDir}/backups`（该目录已废弃）
 * - 从 `settings.last_backups` 读取用户「最近 20 条」选定路径
 * - 每行提供「打开所在目录」icon（解析 `path` 的 parent 后调 `utilOpen`）
 * - 顶部「清空历史」按钮
 *
 * ## Props
 * - `onOpenContainingDir`?: 打开某条历史所在目录的回调（由父组件提供，绑定 utilOpen）
 */
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  useBackupHistory,
  useClearBackupHistory,
  useCreateBackupToPath,
} from "@/hooks/useBackup";
import { save } from "@tauri-apps/plugin-dialog";
import { ExternalLink, Loader2, RotateCw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  /** 打开某条历史所在目录的回调（由父组件绑定 utilOpen） */
  onOpenContainingDir?: (path: string) => void;
}

/** 字节数转可读字符串（"1.2 MB"） */
function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** 生成默认备份文件名（v2.12.0 格式）：`vada.YYYYMMDDHHMM.zip` */
function defaultBackupFileName(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `vada.${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}.zip`;
}

/** 解析 zip 路径所在的父目录（跨平台：支持 `\` 与 `/`） */
function parentDirOf(filePath: string): string {
  const idx = Math.max(filePath.lastIndexOf("\\"), filePath.lastIndexOf("/"));
  return idx > 0 ? filePath.slice(0, idx) : "";
}

/**
 * 一键备份面板
 */
export function BackupPanel({ onOpenContainingDir }: Props) {
  const confirm = useConfirm();
  const history = useBackupHistory();
  const clearHistory = useClearBackupHistory();
  const create = useCreateBackupToPath();
  const creating = create.isPending;
  const last = create.data;

  /**
   * 备份完整流程：
   * 1. useConfirm 弹二次确认
   * 2. save dialog 选路径
   * 3. 调 IPC backup_create_to_path
   */
  const handleBackup = async () => {
    // 1. 二次确认（用户原话文案）
    const ok = await confirm({
      title: "备份全部数据？",
      description:
        "备份全部数据，包括聊天记录、设置、数据库等所有数据。\n请注意，备份过程可能需要一些时间，感谢您的耐心等待。",
      confirmText: "选择备份位置",
    });
    if (!ok) return;

    // 2. 弹原生 save dialog
    let filePath: string | null = null;
    try {
      filePath = await save({
        defaultPath: defaultBackupFileName(),
        filters: [{ name: "Vada 备份", extensions: ["zip"] }],
      });
    } catch (e) {
      // dialog 自身失败（极少）
      console.error("保存对话框失败:", e);
      return;
    }
    if (!filePath) return; // 用户取消

    // 3. 调后端
    try {
      await create.mutateAsync(filePath);
    } catch (e) {
      // 错误信息由下方 banner 显示
      console.error("备份失败:", e);
    }
  };

  /**
   * 清空历史（需二次确认）
   */
  const handleClearHistory = async () => {
    const ok = await confirm({
      title: "清空备份历史？",
      description:
        "将移除最近 20 条备份路径记录（不会删除实际的备份 zip 文件）。",
      confirmText: "清空",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await clearHistory.mutateAsync();
    } catch (e) {
      console.error("清空备份历史失败:", e);
    }
  };

  return (
    <div className="space-y-3" data-testid="backup-panel">
      {/* 操作行：立即备份 */}
      <div className="flex items-center gap-2">
        <Button
          onClick={handleBackup}
          disabled={creating}
          data-testid="backup-create-btn"
        >
          {creating ? (
            <>
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              备份中…
            </>
          ) : (
            <>
              <Save className="mr-1 h-4 w-4" />
              立即备份
            </>
          )}
        </Button>
      </div>

      {/* 最近一次备份反馈 */}
      {last && (
        <div
          className="rounded-md border border-emerald-300/40 bg-emerald-50/40 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
          data-testid="backup-last-result"
        >
          ✓ 已生成 <code className="font-mono">{last.zip_path.split(/[\\/]/).pop()}</code>
          （{last.total_files} 个文件 · {formatBytes(last.total_bytes)} · {last.duration_ms} ms）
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

      {/* 备份历史列表（T-3031：从 settings.last_backups 读取） */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-medium text-muted-foreground">
            最近备份
          </h4>
          <div className="flex items-center gap-1">
            {history.isFetching && (
              <RotateCw
                className="h-3.5 w-3.5 animate-spin text-muted-foreground"
                data-testid="backup-history-loading"
              />
            )}
            {history.data && history.data.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[10px]"
                onClick={handleClearHistory}
                disabled={clearHistory.isPending}
                data-testid="backup-history-clear-btn"
                title="清空最近 20 条备份路径记录（不会删除实际 zip）"
              >
                <Trash2 className="mr-1 h-3 w-3" />
                清空
              </Button>
            )}
          </div>
        </div>

        {history.isLoading && (
          <div className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
            加载中…
          </div>
        )}

        {history.data && history.data.length === 0 && (
          <div
            className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground"
            data-testid="backup-empty"
          >
            暂无备份。点击「立即备份」生成第一个。
          </div>
        )}

        {history.data && history.data.length > 0 && (
          <ul
            className="divide-y divide-border rounded-md border border-border"
            data-testid="backup-list"
          >
            {history.data.map((b) => (
              <li
                key={b.path}
                className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                data-testid="backup-item"
              >
                <div className="min-w-0 flex-1">
                  <div
                    className="truncate font-mono text-foreground/80"
                    title={b.path}
                  >
                    {b.file_name}
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted-foreground">
                    {b.created_at} · {b.total_files} 个文件
                  </div>
                </div>
                <div className="shrink-0 text-muted-foreground tabular-nums">
                  {formatBytes(b.size_bytes)}
                </div>
                {onOpenContainingDir && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => onOpenContainingDir(parentDirOf(b.path))}
                    title={`打开所在目录：${parentDirOf(b.path)}`}
                    data-testid="backup-item-open-dir-btn"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
