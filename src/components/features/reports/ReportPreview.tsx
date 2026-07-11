import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileText } from "lucide-react";

import { renderMarkdown } from "@/lib/markdown";

interface ReportPreviewProps {
  /** 已渲染的 Markdown 内容（占位符已替换为实际值） */
  content: string;
}

/**
 * 报告预览面板（v2.5.1 / T-1032）
 *
 * - 用 `marked` 把 Markdown 解析为 HTML,再用 `DOMPurify` 清洗 XSS
 * - 通过 `dangerouslySetInnerHTML` 注入到 div
 * - 容器加 `vada-markdown` 自定义类(见 globals.css),实现标题/列表/引用/代码块的简单排版
 * - 空内容时显示占位提示
 */
export function ReportPreview({ content }: ReportPreviewProps) {
  const html = renderMarkdown(content);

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
