/**
 * 数据与备份设置卡片（v2.7.10 合并）
 *
 * 包含两块：
 * 1. 数据目录：选择/打开当前数据根目录
 * 2. 备份与恢复：使用现有 BackupPanel 组件 + 保留 v2.7.0 的 M4 阶段预告 Card
 *
 * v2.7.10：从 src/routes/Settings.tsx 拆出。原 DataDirSection（数据目录）
 *          与"备份与恢复"占位 Card 合并到本文件，归入"数据与备份"分类。
 */
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Folder, FolderOpen, FolderSearch } from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { utilOpen } from "@/lib/system";
import { BackupPanel } from "@/components/features/backup/BackupPanel";

interface Props {
  dataDir: string;
  backupDir: string | null;
  onDataDirChange: (v: string) => void;
  onBackupDirChange: (v: string | null) => void;
}

export function DataBackupSection({
  dataDir,
  backupDir,
  onDataDirChange,
  onBackupDirChange,
}: Props) {
  return (
    <div className="space-y-4">
      {/* 数据目录卡片 */}
      <Card>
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
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  const picked = await openDialog({ directory: true, multiple: false });
                  if (typeof picked === "string" && picked && picked !== dataDir) {
                    await onDataDirChange(picked);
                  }
                } catch {
                  // ignore
                }
              }}
              title="选择数据目录（自动保存）"
              data-testid="settings-data-dir-pick"
            >
              <FolderSearch className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                if (dataDir) await utilOpen(dataDir);
              }}
              title="在文件管理器中打开数据目录"
              data-testid="settings-data-dir-open"
            >
              <FolderOpen className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            点击文件夹图标选择新的数据目录。
          </p>
          <Separator className="my-3" />
          <BackupPanel
            dataDir={dataDir}
            backupDirOverride={backupDir}
            onBackupDirChange={onBackupDirChange}
            onOpenBackupsDir={async (p) => {
              await utilOpen(p);
            }}
          />
        </CardContent>
      </Card>

      {/* 备份与恢复占位说明（保留 v2.7.0 M4 阶段预告） */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Folder className="h-4 w-4 text-muted-foreground" />
            备份与恢复
          </CardTitle>
          <CardDescription>计划于 M4 阶段实现完整备份调度</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            当前已支持手动备份（数据库 + 存档根目录打包 ZIP）。
            M4 阶段将补齐自动备份、ZIP 恢复、与 OneDrive / 坚果云等同步盘协同。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
