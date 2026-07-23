/**
 * 一键备份面板（T-3030 / v2.12.0 重构）
 *
 * ## 备份流程
 * 1. 用户点击「立即备份」
 * 2. 弹 useConfirm 二次确认（提示备份范围 + 等待说明）
 * 3. 用户点「选择备份位置」→ 调 `@tauri-apps/plugin-dialog::save({ defaultPath, filters })`
 * 4. 用户选路径 → 调 `backup_create_to_path(zipPath)` IPC 命令
 * 5. 后端返回 BackupResult → 显示成功 banner + 历史列表 invalidate
 *
 * ## 历史列表
 * - 从 `${dataDir}/backups` 读取（用户老备份还在那个目录）
 * - 仅识别 `vada.YYYYMMDDHHMM.zip` 格式（与后端 list_backups 过滤一致）
 * - 点击「打开历史目录」icon 按钮调 `onOpenBackupsDir` 回调
 *
 * ## Props
 * - `dataDir`?: Vada 数据目录（历史列表读取）
 * - `onOpenBackupsDir`?: 打开历史备份目录的回调（由父组件提供，绑定 util_open）
 */
import { useMemo } from "react";
import { FolderOpen, Loader2, RotateCw, Save } from "lucide-react";
import { save } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  useBackupList,
  useCreateBackupToPath,
} from "@/hooks/useBackup";

interface Props {
  /** Vada 数据目录（历史列表从 `${dataDir}/backups` 读取） */
  dataDir?: string;
  /** 打开历史备份目录的回调（父组件绑定 util_open） */
  onOpenBackupsDir?: (path: string) => void;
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

/**
 * 一键备份面板
 */
export function BackupPanel({ dataDir, onOpenBackupsDir }: Props) {
  const confirm = useConfirm();
  const list = useBackupList(
    dataDir ? `${dataDir.replace(/[/\\]+$/, "")}/backups` : undefined,
  );
  const create = useCreateBackupToPath();
  const creating = create.isPending;
  const last = create.data;

  const historyDir = useMemo(
    () => (dataDir ? `${dataDir.replace(/[/\\]+$/, "")}/backups` : undefined),
    [dataDir],
  );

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

  return (
    <div className="space-y-3" data-testid="backup-panel">
      {/* 操作行：立即备份 + 打开历史目录 */}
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
        {onOpenBackupsDir && historyDir && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenBackupsDir(historyDir)}
            className="h-8 px-2"
            data-testid="backup-open-dir-btn"
            title="在文件管理器中打开历史备份目录"
          >
            <FolderOpen className="mr-1 h-3.5 w-3.5" />
            打开历史目录
          </Button>
        )}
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
    </div>
  );
}
