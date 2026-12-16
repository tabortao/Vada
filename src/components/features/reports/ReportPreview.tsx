import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileText } from "lucide-react";

import { renderMarkdown } from "@/lib/markdown";

interface ReportPreviewProps {
  /** 已渲染的 Markdown 内容（占位符已替换为实际值） */
  content: string;
  /**
   * v2.5.7 / T-1044：是否「嵌入模式」
   *
   * - `false`（默认）：独立组件，渲染 Card + 标题 + 内置 ScrollArea
   * - `true`：去掉外层 Card / ScrollArea，仅渲染内容 div
   *   - 用于 ReportViewer / 模板管理预览区（外层已有容器）
   *   - 高度由外层容器决定，避免双重 ScrollArea 滚动冲突
   */
  embedded?: boolean;
  /**
   * v2.41.0：模板预览时高亮 `{{占位符}}` 为变量胶囊
   *
   * 仅在模板管理「预览」Tab 使用，避免把正常报告正文里的内容误高亮。
   */
  highlightPlaceholders?: boolean;
}

/** 把原始 ISO 长时间戳（含纳秒 / 时区）格式化为易读的 `YYYY-MM-DD HH:mm` */
export function formatIsoTimestamps(md: string): string {
  return md.replace(
    /\b(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/g,
    "$1 $2",
  );
}

/** 简单的 HTML 转义（占位符 key 来自用户模板，注入前必须转义） */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * 把渲染后的 HTML 中的 `{{key}}` 替换为变量高亮胶囊
 *
 * 说明：在 `renderMarkdown`（marked + DOMPurify）之后做替换，
 * 注入的标签是本地可控的 span，key 经过 HTML 转义，无 XSS 风险。
 */
function highlightPlaceholderTokens(html: string): string {
  return html.replace(/\{\{([^{}<>]+)\}\}/g, (_match, rawKey: string) => {
    const key = escapeHtml(rawKey.trim());
    return `<span class="vada-placeholder-chip inline-block rounded bg-primary/10 px-1 py-0.5 font-mono text-[11px] text-primary align-baseline">{{${key}}}</span>`;
  });
}

/**
 * 报告预览面板（v2.5.1 / T-1032 → v2.5.7 / T-1044 → v2.41.0 UI 美化）
 *
 * - 用 `marked` 把 Markdown 解析为 HTML，再用 `DOMPurify` 清洗 XSS
 * - 时间戳人性化：正文里的原始 ISO 长时间戳格式化为 `YYYY-MM-DD HH:mm`
 * - 通过 `dangerouslySetInnerHTML` 注入到 div
 * - 容器加 `vada-markdown` 自定义类（见 globals.css），实现标题/列表/引用/代码块的编辑风排版
 * - 空内容时显示占位提示
 * - v2.41.0：去掉独立模式的内层边框（单层清爽容器），支持模板占位符高亮
 */
export function ReportPreview({
  content,
  embedded = false,
  highlightPlaceholders = false,
}: ReportPreviewProps) {
  const formatted = formatIsoTimestamps(content);
  const rawHtml = renderMarkdown(formatted);
  const html = highlightPlaceholders
    ? highlightPlaceholderTokens(rawHtml)
    : rawHtml;

  const body = html ? (
    <div
      className="vada-markdown"
      data-testid="preview-content"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  ) : (
    <p
      className="py-8 text-center text-[11px] text-muted-foreground"
      data-testid="preview-empty"
    >
      （暂无内容）
    </p>
  );

  // v2.5.7 / T-1044：嵌入模式 — 去掉外层 Card / ScrollArea，仅渲染内容
  if (embedded) {
    return <div data-testid="report-preview">{body}</div>;
  }

  // 独立模式 — 自带 Card + ScrollArea（v2.41.0 去掉内层边框，保持单层容器）
  return (
    <Card className="h-full" data-testid="report-preview">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5 text-xs font-medium">
          <FileText className="h-3.5 w-3.5" />
          预览
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[500px] rounded-md bg-secondary/20 p-4">
          {body}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
