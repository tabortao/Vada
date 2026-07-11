/**
 * ReportVersionHistory — 报告版本历史列表 + 恢复（v2.5.0 / T-1029）
 *
 * - 列出该报告的所有版本快照（DESC）
 * - 每行：版本号 / 原因（initial/edit/ai_polish/restore）/ 时间 / 创建者 / 「恢复」按钮
 * - 「恢复」→ `useRestoreReportVersion` + `useConfirm` 二次确认
 * - 「查看」→ 把快照内容传给 `onPreview(content)` 回调（弹层显示）
 */

import { useState } from "react";
import { Eye, History, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { formatDateTime } from "@/lib/format";
import {
  useReportVersions,
  useRestoreReportVersion,
} from "@/hooks/useReports";
import type { ReportVersion } from "@/types/report";

interface ReportVersionHistoryProps {
  /** 报告 ID */
  reportId: string;
  /** 关闭回调（Dialog 父组件用） */
  onClose?: () => void;
  /** 查看快照内容（可选；如未传则不渲染「查看」按钮） */
  onPreview?: (content: string) => void;
}

/** 原因 → 中文标签 + 配色 */
const REASON_LABELS: Record<string, { label: string; cls: string }> = {
  initial: { label: "初始", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  edit: { label: "编辑", cls: "bg-blue-100 text-blue-700 border-blue-200" },
  ai_polish: { label: "AI 润色", cls: "bg-purple-100 text-purple-700 border-purple-200" },
  restore: { label: "恢复", cls: "bg-amber-100 text-amber-700 border-amber-200" },
};

/** 创建者 → 中文标签 */
const CREATOR_LABELS: Record<string, string> = {
  user: "用户",
  ai: "AI",
  system: "系统",
};

export function ReportVersionHistory({
  reportId,
  onPreview,
}: ReportVersionHistoryProps) {
  const { data: versions = [], isLoading } = useReportVersions(reportId);
  const restoreMut = useRestoreReportVersion();
  const confirm = useConfirm();
  const [restoringId, setRestoringId] = useState<string | null>(null);

  async function handleRestore(v: ReportVersion) {
    const ok = await confirm({
      title: "恢复此版本？",
      description: `将把当前内容覆盖为「${REASON_LABELS[v.reason]?.label ?? v.reason}（${formatDateTime(v.created_at)}）」的快照。\n恢复后会自动保存一个新的「恢复」版本。`,
      variant: "danger",
      confirmText: "确认恢复",
    });
    if (!ok) return;
    setRestoringId(v.id);
    restoreMut.mutate(
      { id: reportId, version_id: v.id },
      {
        onSuccess: () => {
          setRestoringId(null);
          toast.success("已恢复该版本");
        },
        onError: (e) => {
          setRestoringId(null);
          toast.error("恢复失败：" + (e as Error).message);
        },
      },
    );
  }

  if (isLoading) {
    return (
      <div
        className="flex h-[200px] items-center justify-center text-[11px] text-muted-foreground"
        data-testid="versions-loading"
      >
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        加载版本历史…
      </div>
    );
  }

  if (versions.length === 0) {
    return (
      <div
        className="flex h-[200px] flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground"
        data-testid="versions-empty"
      >
        <History className="h-6 w-6 opacity-40" />
        <span>暂无版本历史</span>
      </div>
    );
  }

  return (
    <div className="space-y-2" data-testid="version-history">
      <ScrollArea className="h-[400px] pr-2">
        <div className="space-y-1.5">
          {versions.map((v, idx) => {
            const reason = REASON_LABELS[v.reason] ?? {
              label: v.reason,
              cls: "bg-slate-100 text-slate-600",
            };
            const creator = v.created_by ? CREATOR_LABELS[v.created_by] ?? v.created_by : null;
            const isLatest = idx === 0;
            const isRestoring = restoringId === v.id;
            return (
              <div
                key={v.id}
                className="flex items-start justify-between gap-2 rounded-md border border-border bg-background px-2 py-1.5"
                data-testid={`version-item-${v.id}`}
              >
                <div className="flex-1 space-y-1 overflow-hidden">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-medium" data-testid="version-no">
                      #{versions.length - idx}
                    </span>
                    <Badge
                      variant="outline"
                      className={`text-[10px] ${reason.cls}`}
                      data-testid="version-reason"
                    >
                      {reason.label}
                    </Badge>
                    {isLatest && (
                      <Badge
                        variant="outline"
                        className="bg-emerald-50 text-[10px] text-emerald-700"
                        data-testid="version-latest"
                      >
                        当前
                      </Badge>
                    )}
                    {creator && (
                      <span className="text-[10px] text-muted-foreground" data-testid="version-creator">
                        · {creator}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-muted-foreground" data-testid="version-time">
                    {formatDateTime(v.created_at)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {onPreview ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-[11px]"
                      onClick={() => onPreview(v.content_md)}
                      data-testid={`version-preview-${v.id}`}
                    >
                      <Eye className="mr-1 h-3 w-3" />
                      查看
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px]"
                    onClick={() => handleRestore(v)}
                    disabled={isRestoring || isLatest}
                    data-testid={`version-restore-${v.id}`}
                  >
                    {isRestoring ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <RotateCcw className="mr-1 h-3 w-3" />
                    )}
                    恢复
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
