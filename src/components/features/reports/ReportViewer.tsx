/**
 * ReportViewer — 报告查看/编辑/复制/删除（v2.5.0 / T-1029 → v2.5.8 / 任务 37）
 *
 * - 默认 Markdown **预览**（复用 `ReportPreview`）
 * - 「编辑」模式：Textarea + 2s 防抖自动保存
 * - 「复制内容」→ `navigator.clipboard.writeText` + toast
 * - 「删除」→ `useConfirm` 二次确认 → 调 `useDeleteReport` + 触发 `onDeleted?` 回调
 *
 * **v2.5.8 / 任务 37**：取消历史版本功能，移除「历史」按钮与 Dialog。
 *
 * **v2.5.7 / T-1044 高度适配**：
 * - 旧版用 `Card h-full` 期望父容器有高度——但父是 TabsContent 无固定高度
 * - 新版：外层 Card 自身用 `flex flex-col h-full` 接管剩余空间
 *   - CardHeader 固定
 *   - CardContent 用 `flex-1 overflow-hidden` 包裹 ScrollArea
 *   - ScrollArea 用 `h-full` 接管滚动
 *
 * **v2.5.7 / T-1044 编辑风**：
 * - 标题用衬线 + 字母间距 tight
 * - 状态徽章用 `.vada-status-chip` 编辑感样式
 * - 工具栏按钮统一用 ghost / outline + 极简风格
 * - 元数据用 tabular-nums + 细线分隔
 */

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { ReportPreview } from "./ReportPreview";
import {
  useDeleteReport,
  useReportContent,
  useUpdateReportContent,
  useUpdateReport,
} from "@/hooks/useReports";
import { useProjects } from "@/hooks/useProjects";
import {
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

  // v2.41.0：导出 Markdown（前端 Blob 下载，不改后端接口）
  function handleExport() {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${titleText.replace(/[\\/:*?"<>|]/g, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("已导出 Markdown");
  }

  // 删除报告
  async function handleDelete() {
    const ok = await confirm({
      title: "删除报告",
      description: `确定删除「${REPORT_TYPE_LABELS[report.report_type] ?? report.report_type}（${report.period_start} ~ ${report.period_end}）」？\n磁盘上的 .md 文件将一并删除。`,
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
  const isFinal = status === "final";

  return (
    <Card
      className="vada-report-paper flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="report-viewer"
    >
        <CardContent className="flex min-h-0 flex-1 flex-col gap-3 p-3">
          {/* 标题区：编辑风 — 衬线大标题 + 状态徽章 + 元数据 */}
          <div className="flex items-start justify-between gap-3 border-b border-border/40 pb-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-baseline gap-2">
                <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <h2
                  className="vada-report-title truncate"
                  data-testid="viewer-title"
                >
                  {titleText}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground tabular-nums">
                <span
                  className="vada-status-chip"
                  data-status={status}
                  data-testid="viewer-status"
                >
                  {statusLabel}
                </span>
                {report.ai_polished ? (
                  <span
                    className="vada-status-chip border-primary/40 bg-primary/10 text-primary"
                    data-status="ai"
                    data-testid="viewer-ai-polished"
                  >
                    ✨ AI
                  </span>
                ) : null}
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
                <span className="text-muted-foreground/70">
                  · 更新 {formatDateTime(report.updated_at ?? report.generated_at)}
                </span>
              </div>
            </div>
          </div>

          {/* 工具栏 */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            data-testid="viewer-toolbar"
          >
            <Button
              type="button"
              variant={mode === "preview" ? "default" : "ghost"}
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
              variant={mode === "edit" ? "default" : "ghost"}
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setMode("edit")}
              data-testid="mode-edit"
            >
              <Edit3 className="mr-1 h-3 w-3" />
              编辑
            </Button>
            <span className="vada-divider-dot" />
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
              {/* v2.41.0：统一按钮规范 — 定稿/恢复草稿主色描边，复制中性描边，删除图标危险态 */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={
                  isFinal
                    ? "h-7 border-border/70 text-[11px]"
                    : "h-7 border-primary/40 bg-primary/5 text-[11px] text-primary hover:bg-primary/10"
                }
                onClick={handleToggleStatus}
                data-testid="toggle-status"
              >
                {isFinal ? (
                  <RotateCcw className="mr-1 h-3 w-3" />
                ) : (
                  <Check className="mr-1 h-3 w-3" />
                )}
                {isFinal ? "恢复草稿" : "设为定稿"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 border-border/70 text-[11px]"
                onClick={handleExport}
                data-testid="export-markdown"
                title="导出 Markdown"
              >
                <Download className="mr-1 h-3 w-3" />
                导出
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 border-border/70 text-[11px]"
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
                className="h-7 w-7 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={handleDelete}
                data-testid="delete-viewer"
                aria-label="删除报告"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </div>

          {/* 主体：预览 / 编辑 — 接管剩余高度
           *
           * v2.28.6 修复：预览模式改用原生 `div + overflow-y-auto` 替代 ScrollArea。
           * 根因：Radix ScrollArea 的 Viewport 用 `h-full`（百分比高度），在多层 flex
           * 嵌套中存在时序解析问题——当内容超过 Viewport 高度时，Viewport 的 `h-full`
           * 解析为 Root 的 content-height（而非 flex 分配的 height），导致滚动条不触发，
           * 用户反馈"预览模式下无法滚动下拉查看完整报告"。
           * 改为原生 `overflow-y-auto`：滚动行为完全由浏览器原生处理，不依赖 `h-full`
           * 解析，在任意 flex 链路下都能正确触发滚动（与 Tasks/Settings 等页面一致）。
           *
           * 高度链路（自上而下，每层都必须有 `min-h-0`）：
           * - Reports.tsx L170 `flex min-h-0 flex-1 flex-col`
           * - Reports.tsx L171 `flex min-h-0 flex-1 flex-col`（v2.28.6 补 min-h-0）
           * - Reports.tsx L172 Tabs `flex min-h-0 flex-1 flex-col`（v2.28.6 补 min-h-0）
           * - TabsContent `data-[state=active]:min-h-0 data-[state=active]:flex-1`
           * - grid `min-h-0 flex-1` → 右栏 `flex min-h-0 flex-col` → L279 `flex min-h-0 flex-1 flex-col`
           * - Card `flex h-full min-h-0 flex-col overflow-hidden`
           * - CardContent `flex min-h-0 flex-1 flex-col`
           * - 本 div `flex min-h-0 flex-1 flex-col overflow-hidden`
           * - 预览 div `min-h-0 flex-1 overflow-y-auto`（原生滚动）
           */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {isLoading ? (
              <div
                className="flex min-h-0 flex-1 items-center justify-center text-[11px] text-muted-foreground"
                data-testid="viewer-loading"
              >
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                加载中…
              </div>
            ) : mode === "preview" ? (
              // v2.41.0：去掉内层嵌套边框，内容直接融于外层纸张/卡片
              <div
                className="min-h-0 flex-1 overflow-y-auto"
                data-testid="viewer-preview-scroll"
              >
                <div className="px-7 py-5" data-testid="viewer-preview">
                  <ReportPreview content={content} embedded />
                </div>
              </div>
            ) : (
              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="在此编辑 Markdown…"
                className="min-h-0 flex-1 w-full resize-none border-0 bg-transparent p-4 font-mono text-[12px] leading-relaxed shadow-none focus-visible:ring-0"
                data-testid="viewer-textarea"
              />
            )}
          </div>
        </CardContent>
    </Card>
  );
}
