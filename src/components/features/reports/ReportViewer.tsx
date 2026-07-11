/**
 * ReportViewer — 报告查看/编辑/历史/复制/删除（v2.5.0 / T-1029）
 *
 * - 默认 Markdown **预览**（复用 `ReportPreview`）
 * - 「编辑」模式：Textarea + 2s 防抖自动保存
 * - 「历史」→ 弹 Dialog 显示 `ReportVersionHistory`
 * - 「复制内容」→ `navigator.clipboard.writeText` + toast
 * - 「删除」→ `useConfirm` 二次确认 → 调 `useDeleteReport` + 触发 `onDeleted?` 回调
 */

import { useEffect, useRef, useState } from "react";
import { Copy, Edit3, Eye, History, Loader2, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { ReportPreview } from "./ReportPreview";
import { ReportVersionHistory } from "./ReportVersionHistory";
import {
  useDeleteReport,
  useReportContent,
  useUpdateReportContent,
  useUpdateReport,
} from "@/hooks/useReports";
import { useProjects } from "@/hooks/useProjects";
import {
  REPORT_STATUS_COLORS,
  REPORT_STATUS_LABELS,
  REPORT_TYPE_LABELS,
  type Report,
} from "@/types/report";
import { formatDateTime } from "@/lib/format";

interface ReportViewerProps {
  /** 当前查看的报告 */
  report: Report;
  /**
   * v2.5.2 / T-1034：报告更新后回调（定稿 / 改状态 / 自动保存后）
   *
   * - 父组件 Routes.tsx 用 selectedReport state 持有"快照"，定稿后不会自动刷新
   * - 把最新 report 通过 onUpdated 传回父组件，让徽章（草稿 / 已定稿）实时反映
   * - 与 `useUpdateReport` 的 setQueryData 双重保险（get 缓存 + 父 state）
   */
  onUpdated?: (report: Report) => void;
  /** 删除后回调（父组件清空选中态） */
  onDeleted?: (id: string) => void;
}

/** 自动保存防抖时长（毫秒） */
const AUTOSAVE_DEBOUNCE_MS = 2000;

export function ReportViewer({
  report,
  onUpdated,
  onDeleted,
}: ReportViewerProps) {
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const [content, setContent] = useState<string>("");
  const [initialContent, setInitialContent] = useState<string>("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // 用 ref 防止 useEffect 闭包陷阱
  const contentRef = useRef(content);
  contentRef.current = content;

  const { data: reportContent, isLoading } = useReportContent(report.id);
  const { data: projects = [] } = useProjects();
  const updateContentMut = useUpdateReportContent();
  const updateReportMut = useUpdateReport();
  const deleteMut = useDeleteReport();
  const confirm = useConfirm();

  // 拉取内容后填充
  useEffect(() => {
    if (reportContent) {
      setContent(reportContent.content_md);
      setInitialContent(reportContent.content_md);
    }
  }, [reportContent]);

  // 切换报告 → 重置为预览模式
  useEffect(() => {
    setMode("preview");
  }, [report.id]);

  // 自动保存：编辑模式下，内容变化 + 停顿 2s 触发
  useEffect(() => {
    if (mode !== "edit") return;
    if (content === initialContent) return;
    if (content.trim() === "") return;

    const timer = setTimeout(() => {
      setSaving(true);
      updateContentMut.mutate(
        { id: report.id, content_md: contentRef.current },
        {
          onSuccess: () => {
            setSaving(false);
            setInitialContent(contentRef.current);
            toast.success("已自动保存");
          },
          onError: (e) => {
            setSaving(false);
            toast.error("保存失败：" + (e as Error).message);
          },
        },
      );
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, mode, report.id, initialContent]);

  // 切换定稿状态
  async function handleToggleStatus() {
    const next = report.status === "final" ? "draft" : "final";
    updateReportMut.mutate(
      { id: report.id, input: { status: next } },
      {
        onSuccess: (updated) => {
          toast.success(next === "final" ? "已定稿" : "已恢复为草稿");
          // v2.5.2 / T-1034：通知父组件刷新 selectedReport，状态徽章实时更新
          onUpdated?.(updated);
        },
        onError: (e) => {
          toast.error("更新状态失败：" + (e as Error).message);
        },
      },
    );
  }

  // 复制内容到剪贴板
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("已复制到剪贴板");
    } catch {
      toast.error("复制失败");
    }
  }

  // 删除报告
  async function handleDelete() {
    const ok = await confirm({
      title: "删除报告",
      description: `确定删除「${REPORT_TYPE_LABELS[report.report_type] ?? report.report_type}（${report.period_start} ~ ${report.period_end}）」？\n磁盘上的 .md 文件与版本历史将一并删除。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    deleteMut.mutate(report.id, {
      onSuccess: () => {
        toast.success("报告已删除");
        onDeleted?.(report.id);
      },
      onError: (e) => {
        toast.error("删除失败：" + (e as Error).message);
      },
    });
  }

  // 标题
  const titleText =
    report.title ??
    `${REPORT_TYPE_LABELS[report.report_type] ?? report.report_type}（${report.period_start} ~ ${report.period_end}）`;

  // 项目名
  const project = projects.find((p) => p.id === report.project_id);
  const status = report.status ?? "draft";
  const statusLabel = REPORT_STATUS_LABELS[status] ?? status;
  const statusCls = REPORT_STATUS_COLORS[status] ?? REPORT_STATUS_COLORS.draft;
  const isFinal = status === "final";

  return (
    <>
      <Card className="h-full" data-testid="report-viewer">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 space-y-1">
              <CardTitle
                className="text-sm font-medium"
                data-testid="viewer-title"
              >
                {titleText}
              </CardTitle>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                <Badge
                  variant="outline"
                  className={`text-[10px] ${statusCls}`}
                  data-testid="viewer-status"
                >
                  {statusLabel}
                </Badge>
                <span data-testid="viewer-period">
                  {report.period_start} ~ {report.period_end}
                </span>
                {project ? (
                  <span data-testid="viewer-project">· {project.name}</span>
                ) : null}
                {report.file_size != null ? (
                  <span className="text-muted-foreground/70">
                    · {Math.max(1, Math.round(report.file_size / 1024))} KB
                  </span>
                ) : null}
                {report.updated_at ? (
                  <span className="text-muted-foreground/70">
                    · 更新 {formatDateTime(report.updated_at)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 p-3">
          {/* 工具栏 */}
          <div className="flex flex-wrap items-center gap-1.5" data-testid="viewer-toolbar">
            <Button
              type="button"
              variant={mode === "preview" ? "default" : "outline"}
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setMode("preview")}
              data-testid="mode-preview"
            >
              <Eye className="mr-1 h-3 w-3" />
              预览
            </Button>
            <Button
              type="button"
              variant={mode === "edit" ? "default" : "outline"}
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setMode("edit")}
              data-testid="mode-edit"
            >
              <Edit3 className="mr-1 h-3 w-3" />
              编辑
            </Button>
            <div className="ml-auto flex items-center gap-1.5">
              {mode === "edit" && (saving || content !== initialContent) ? (
                <span
                  className="flex items-center gap-1 text-[10px] text-muted-foreground"
                  data-testid="autosave-hint"
                >
                  {saving ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  {saving ? "保存中…" : "2s 后自动保存"}
                </span>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-[11px]"
                onClick={handleToggleStatus}
                data-testid="toggle-status"
              >
                {isFinal ? "恢复草稿" : "定稿"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setHistoryOpen(true)}
                data-testid="open-history"
              >
                <History className="mr-1 h-3 w-3" />
                历史
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-[11px]"
                onClick={handleCopy}
                data-testid="copy-content"
              >
                <Copy className="mr-1 h-3 w-3" />
                复制
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-destructive"
                onClick={handleDelete}
                data-testid="delete-viewer"
                aria-label="删除报告"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </div>

          {/* 主体：预览 / 编辑 */}
          {isLoading ? (
            <div
              className="flex h-[400px] items-center justify-center text-[11px] text-muted-foreground"
              data-testid="viewer-loading"
            >
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              加载中…
            </div>
          ) : mode === "preview" ? (
            <div data-testid="viewer-preview">
              <ReportPreview content={content} />
            </div>
          ) : (
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="在此编辑 Markdown…"
              rows={20}
              className="font-mono text-[11px] leading-relaxed"
              data-testid="viewer-textarea"
            />
          )}
        </CardContent>
      </Card>

      {/* 历史版本 Dialog */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent
          className="max-w-2xl"
          data-testid="history-dialog"
        >
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-base">版本历史</DialogTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setHistoryOpen(false)}
                aria-label="关闭"
                data-testid="close-history"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </DialogHeader>
          <ReportVersionHistory
            reportId={report.id}
            onClose={() => setHistoryOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
