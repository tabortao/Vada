/** 文档版本记录对话框（v2.29.0）：列表 + 预览 + 恢复 */

import { useEffect, useState } from "react";
import { History, RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  useProjectDocVersion,
  useProjectDocVersions,
  useRestoreProjectDocVersion,
} from "@/hooks/useProjectDocs";
import { renderDocMarkdown } from "@/lib/docMarkdown";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/errors";
import type { ProjectDoc } from "@/types/projectDoc";

interface Props {
  docId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentVersion: number;
  /** 编辑器中存在未保存修改时，恢复会丢弃本地草稿 */
  hasUnsavedChanges?: boolean;
  onRestored: (doc: ProjectDoc) => void;
}

export function DocVersionsDialog({
  docId,
  open,
  onOpenChange,
  currentVersion,
  hasUnsavedChanges = false,
  onRestored,
}: Props) {
  const { data: versions = [], isLoading } = useProjectDocVersions(docId, open);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data: detail, isLoading: detailLoading } = useProjectDocVersion(selectedId);
  const restore = useRestoreProjectDocVersion();
  const confirm = useConfirm();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedId(null);
    setError(null);
  }, [docId]);

  useEffect(() => {
    if (!open || versions.length === 0) return;
    if (!selectedId || !versions.some((v) => v.id === selectedId)) {
      setSelectedId(versions[0].id);
    }
  }, [open, versions, selectedId]);

  const handleRestore = async () => {
    if (!detail) return;
    const ok = await confirm({
      title: `恢复版本 v${detail.version}`,
      description: hasUnsavedChanges
        ? "当前还有未保存的修改。恢复会直接用所选版本覆盖，并清除本地草稿；这些修改不会进入历史快照。"
        : "当前内容会先保存为一份版本快照，再用所选版本覆盖。",
      confirmText: "恢复此版本",
      variant: hasUnsavedChanges ? "danger" : undefined,
    });
    if (!ok) return;
    setError(null);
    try {
      const doc = await restore.mutateAsync({
        version_id: detail.id,
        base_version: currentVersion,
      });
      onRestored(doc);
      onOpenChange(false);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl" data-testid="doc-versions-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />
            版本记录
          </DialogTitle>
          <DialogDescription className="text-xs">
            自动保存每 5 分钟生成一次检查点，手动「保存版本」会立即生成快照；最多保留 100 份。
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-[320px] grid-cols-1 gap-3 md:grid-cols-[220px_1fr]">
          <div className="max-h-[48vh] overflow-y-auto rounded-md border border-border">
            {isLoading ? (
              <div className="p-4 text-center text-xs text-muted-foreground">加载中…</div>
            ) : versions.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground" data-testid="doc-versions-empty">
                还没有版本快照。手动「保存版本」即可创建第一份。
              </div>
            ) : (
              versions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedId(v.id)}
                  className={cn(
                    "flex w-full flex-col items-start gap-0.5 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-secondary/40",
                    selectedId === v.id && "bg-primary/10",
                  )}
                  data-testid={`doc-version-item-${v.version}`}
                >
                  <span className="text-xs font-medium">v{v.version}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {formatDateTime(v.created_at)} · {v.content_length} 字
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="flex min-w-0 flex-col rounded-md border border-border">
            {detailLoading ? (
              <div className="p-4 text-center text-xs text-muted-foreground">加载版本内容…</div>
            ) : !detail ? (
              <div className="p-4 text-center text-xs text-muted-foreground">选择左侧版本查看内容</div>
            ) : (
              <>
                <div className="border-b border-border px-3 py-2">
                  <div className="truncate text-xs font-medium">{detail.title}</div>
                  <div className="text-[10px] text-muted-foreground">
                    v{detail.version} · {formatDateTime(detail.created_at)}
                  </div>
                </div>
                <div className="max-h-[34vh] flex-1 overflow-y-auto px-3 py-2">
                  {detail.content.trim() ? (
                    <div
                      className="markdown-body text-xs"
                      dangerouslySetInnerHTML={{ __html: renderDocMarkdown(detail.content) }}
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">（空白内容）</span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
                  {error ? (
                    <span className="truncate text-[10px] text-destructive" title={error}>
                      {error}
                    </span>
                  ) : hasUnsavedChanges ? (
                    <span className="text-[10px] text-amber-600 dark:text-amber-400">
                      有未保存修改，恢复会丢弃草稿
                    </span>
                  ) : (
                    <span className="text-[10px] text-muted-foreground">恢复前会自动备份当前内容</span>
                  )}
                  <Button
                    size="sm"
                    className="h-7 text-xs"
                    onClick={handleRestore}
                    disabled={restore.isPending}
                    data-testid="doc-version-restore"
                  >
                    <RotateCcw className="mr-1 h-3 w-3" />
                    {restore.isPending ? "恢复中…" : "恢复此版本"}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
