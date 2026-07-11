/**
 * ReportList — 报告列表卡片（侧栏 / Dashboard 复用，v2.5.0 / T-1028）
 *
 * - 列表按 `generated_at DESC` 排序（由后端 list 保证）
 * - 每行：类型徽章 + 状态徽章 + 周期 + 创建时间 + 操作（定稿 / 删除）
 * - AI 已润色显示紫色星标
 * - 删除 / 定稿 操作均通过 `useConfirm` 二次确认 + `toast` 反馈
 * - 删除 / 定稿完成后弹 toast 提示成功 / 失败
 */
import { Calendar, FileText, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Empty } from "@/components/features/common/Empty";
import { useDeleteReport, useUpdateReport } from "@/hooks/useReports";
import { formatDateTime } from "@/lib/format";
import {
  REPORT_STATUS_COLORS,
  REPORT_STATUS_LABELS,
  REPORT_TYPE_LABELS,
  type Report,
  type ReportStatus,
} from "@/types/report";

interface ReportListProps {
  reports: Report[];
  /** 点击报告项的回调（父组件可弹出预览） */
  onSelect?: (report: Report) => void;
}

export function ReportList({ reports, onSelect }: ReportListProps) {
  const del = useDeleteReport();
  const update = useUpdateReport();
  const confirm = useConfirm();

  if (reports.length === 0) {
    return (
      <Card data-testid="report-list-empty">
        <CardContent className="py-6">
          <Empty
            icon={<FileText className="h-6 w-6" />}
            title="尚无报告"
            desc="切换到周报 / 月报 / 年报 Tab 开始生成"
          />
        </CardContent>
      </Card>
    );
  }

  async function handleDelete(r: Report, e: React.MouseEvent) {
    e.stopPropagation();
    const ok = await confirm({
      title: "删除报告",
      description: `确定删除「${REPORT_TYPE_LABELS[r.report_type] ?? r.report_type}（${r.period_start} ~ ${r.period_end}）」？`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    del.mutate(r.id, {
      onSuccess: () => {
        toast.success("报告已删除");
      },
      onError: (err) => {
        toast.error("删除失败：" + (err as Error).message);
      },
    });
  }

  function handleMarkFinal(r: Report, e: React.MouseEvent) {
    e.stopPropagation();
    update.mutate(
      { id: r.id, input: { status: "final" as ReportStatus } },
      {
        onSuccess: () => {
          toast.success("已定稿");
        },
        onError: (err) => {
          toast.error("定稿失败：" + (err as Error).message);
        },
      },
    );
  }

  return (
    <Card data-testid="report-list">
      <CardContent className="space-y-1.5 p-3">
        {reports.map((r) => {
          const typeLabel = REPORT_TYPE_LABELS[r.report_type] ?? r.report_type;
          const status = r.status ?? "draft";
          const statusLabel = REPORT_STATUS_LABELS[status] ?? status;
          const statusCls = REPORT_STATUS_COLORS[status] ?? REPORT_STATUS_COLORS.draft;
          return (
            <div
              key={r.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelect?.(r)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSelect?.(r);
              }}
              className="group flex cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-background px-2 py-1.5 text-xs transition-colors hover:border-primary/40 hover:bg-accent/30"
              data-testid="report-item"
            >
              <div className="flex flex-1 flex-col gap-0.5 overflow-hidden">
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline" className="text-[10px]">
                    {typeLabel}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${statusCls}`}
                    data-testid="report-status"
                  >
                    {statusLabel}
                  </Badge>
                  {r.ai_polished === 1 && (
                    <Sparkles className="h-3 w-3 text-purple-500" aria-label="AI 已润色" />
                  )}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <Calendar className="h-2.5 w-2.5" />
                  {r.period_start} ~ {r.period_end}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {formatDateTime(r.generated_at)}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                {status === "draft" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-5 px-1 text-[10px]"
                    onClick={(e) => handleMarkFinal(r, e)}
                    data-testid="mark-final"
                  >
                    定稿
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0 text-destructive"
                  onClick={(e) => handleDelete(r, e)}
                  data-testid="delete-report"
                  aria-label="删除"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
