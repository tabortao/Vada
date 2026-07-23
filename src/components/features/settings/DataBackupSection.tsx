/**
 * 数据与备份设置（T-3030 / v2.12.0 重构）
 *
 * 3 个独立 Card：
 * 1. 数据目录（path 只读 + 修改/打开 icon + 提示文案）
 * 2. 数据备份（嵌入 BackupPanel：每次选位置）
 * 3. 数据恢复（destructive 按钮 + 结果/错误 banner + 自动重启）
 *
 * ## 三个 handler 的二次确认
 * - 修改目录 → 弹确认（"修改会复制数据并自动重启…"）→ 选目录 → data_dir_change → app_restart
 * - 打开目录 → util_open(dataDir)
 * - 恢复备份 → 弹 danger 确认（"恢复会覆盖当前数据…"）→ 选 zip → backup_restore → app_restart
 *
 * v2.7.10 之前：单 Card 包含数据目录 + 备份 + M4 占位
 * v2.12.0 起：拆为 3 个独立 Card
 */
import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Database,
  Folder,
  FolderOpen,
  FolderSearch,
  Loader2,
  Upload,
} from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useDataDirChange, useAppRestart, useRestoreBackup } from "@/hooks/useBackup";
import { utilOpen } from "@/lib/system";
import { BackupPanel } from "@/components/features/backup/BackupPanel";

interface Props {
  /** 当前数据目录（绝对路径） */
  dataDir: string;
}

export function DataBackupSection({ dataDir }: Props) {
  const confirm = useConfirm();
  const dataDirChange = useDataDirChange();
  const restart = useAppRestart();
  const restore = useRestoreBackup();

  /**
   * 跟踪修改目录/恢复操作的「成功但未重启」状态
   * 用于在 banner 上显示「即将重启」
   */
  const [pendingRestart, setPendingRestart] = useState<null | "data-dir" | "restore">(null);

  /** ① 修改数据目录 */
  const handleChangeDataDir = async () => {
    const ok = await confirm({
      title: "修改数据目录？",
      description:
        "修改目录会将原始目录的全部数据复制到新位置，并自动重启应用。\n复制过程可能需要一些时间。",
      confirmText: "选择新目录",
    });
    if (!ok) return;
    let picked: string | string[] | null = null;
    try {
      picked = await openDialog({ directory: true, multiple: false });
    } catch (e) {
      console.error("目录选择失败:", e);
      return;
    }
    if (typeof picked !== "string" || !picked) return;
    try {
      await dataDirChange.mutateAsync(picked);
      setPendingRestart("data-dir");
      // 成功后再触发重启
      await restart.mutateAsync();
    } catch (e) {
      // 失败由 banner 显示
      console.error("修改数据目录失败:", e);
    }
  };

  /** ② 打开数据目录 */
  const handleOpenDataDir = async () => {
    if (dataDir) await utilOpen(dataDir);
  };

  /** ③ 恢复备份 */
  const handleRestore = async () => {
    const ok = await confirm({
      variant: "danger",
      title: "恢复备份会覆盖当前数据！",
      description:
        "恢复操作将使用备份数据覆盖当前所有应用数据。\n请注意，恢复过程可能需要一些时间，感谢您的耐心等待。",
      confirmText: "选择备份文件",
    });
    if (!ok) return;
    let picked: string | string[] | null = null;
    try {
      picked = await openDialog({
        filters: [{ name: "Vada 备份", extensions: ["zip"] }],
        multiple: false,
      });
    } catch (e) {
      console.error("文件选择失败:", e);
      return;
    }
    if (typeof picked !== "string" || !picked) return;
    try {
      await restore.mutateAsync(picked);
      setPendingRestart("restore");
      // 成功后再触发重启
      await restart.mutateAsync();
    } catch (e) {
      // 失败由 banner 显示
      console.error("恢复失败:", e);
    }
  };

  const isChangingDir =
    dataDirChange.isPending || (pendingRestart === "data-dir" && restart.isPending);
  const isRestoring =
    restore.isPending || (pendingRestart === "restore" && restart.isPending);

  return (
    <div className="space-y-4" data-testid="data-backup-section">
      {/* ─── Card 1: 数据目录 ─────────────────────────── */}
      <Card data-testid="settings-data-dir-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Folder className="h-4 w-4 text-primary" />
            数据目录
          </CardTitle>
          <CardDescription>数据库与项目存档根目录</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2">
            <Input
              value={dataDir}
              readOnly
              className="text-mono text-xs"
              data-testid="settings-data-dir-input"
            />
            <Button
              size="icon"
              variant="outline"
              onClick={handleChangeDataDir}
              disabled={isChangingDir}
              title="修改目录（复制并自动重启）"
              data-testid="settings-data-dir-pick"
            >
              {isChangingDir ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FolderSearch className="h-3.5 w-3.5" />
              )}
            </Button>
            <Button
              size="icon"
              variant="outline"
              onClick={handleOpenDataDir}
              disabled={!dataDir}
              title="在文件管理器中打开数据目录"
              data-testid="settings-data-dir-open"
            >
              <FolderOpen className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            点击修改目录图标会复制现有数据并自动重启应用。
          </p>
          {pendingRestart === "data-dir" && (
            <div
              className="rounded-md border border-emerald-300/40 bg-emerald-50/40 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
              data-testid="settings-data-dir-success"
            >
              ✓ 数据目录已迁移成功，应用即将重启…
            </div>
          )}
          {dataDirChange.isError && !pendingRestart && (
            <div
              className="rounded-md border border-red-300/40 bg-red-50/40 px-3 py-2 text-xs text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
              data-testid="settings-data-dir-error"
            >
              ✗ 修改数据目录失败：
              {String((dataDirChange.error as Error)?.message ?? dataDirChange.error)}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── Card 2: 数据备份 ─────────────────────────── */}
      <Card data-testid="settings-backup-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" />
            数据备份
          </CardTitle>
          <CardDescription>
            备份全部数据（聊天记录、设置、数据库等所有数据）
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BackupPanel
            dataDir={dataDir}
            onOpenBackupsDir={async (p) => {
              await utilOpen(p);
            }}
          />
        </CardContent>
      </Card>

      {/* ─── Card 3: 数据恢复 ─────────────────────────── */}
      <Card data-testid="settings-restore-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-destructive" />
            数据恢复
          </CardTitle>
          <CardDescription>
            从备份 zip 恢复数据（覆盖当前所有数据，应用将自动重启）
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button
            variant="destructive"
            onClick={handleRestore}
            disabled={isRestoring}
            data-testid="settings-restore-btn"
          >
            {isRestoring ? (
              <>
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                恢复中…
              </>
            ) : (
              <>
                <Upload className="mr-1 h-4 w-4" />
                恢复备份
              </>
            )}
          </Button>
          {pendingRestart === "restore" && (
            <div
              className="rounded-md border border-emerald-300/40 bg-emerald-50/40 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
              data-testid="settings-restore-success"
            >
              ✓ 恢复成功，应用即将重启…
            </div>
          )}
          {restore.isError && !pendingRestart && (
            <div
              className="rounded-md border border-red-300/40 bg-red-50/40 px-3 py-2 text-xs text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
              data-testid="settings-restore-error"
            >
              ✗ 恢复失败：
              {String((restore.error as Error)?.message ?? restore.error)}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
