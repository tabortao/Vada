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
   *   - 用于模板管理 Tab 的预览面板
   * - `true`：去掉外层 Card / ScrollArea，仅渲染内容 div
   *   - 用于 ReportViewer 的预览区（外层已有 Card + ScrollArea）
   *   - 高度由外层容器决定，避免双重 ScrollArea 滚动冲突
   */
  embedded?: boolean;
}

/**
 * 报告预览面板（v2.5.1 / T-1032 → v2.5.7 / T-1044）
 *
 * - 用 `marked` 把 Markdown 解析为 HTML,再用 `DOMPurify` 清洗 XSS
 * - 通过 `dangerouslySetInnerHTML` 注入到 div
 * - 容器加 `vada-markdown` 自定义类(见 globals.css),实现标题/列表/引用/代码块的编辑风排版
 * - 空内容时显示占位提示
 */
export function ReportPreview({ content, embedded = false }: ReportPreviewProps) {
  const html = renderMarkdown(content);

  // v2.5.7 / T-1044：嵌入模式 — 去掉外层 Card / ScrollArea，仅渲染内容
  if (embedded) {
    return (
      <div data-testid="report-preview">
        {html ? (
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
        )}
      </div>
    );
  }

  // 独立模式 — 自带 Card + ScrollArea
  return (
    <Card className="h-full" data-testid="report-preview">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5 text-xs font-medium">
          <FileText className="h-3.5 w-3.5" />
          预览
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[500px] rounded-md border border-border bg-card p-4">
          {html ? (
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
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
