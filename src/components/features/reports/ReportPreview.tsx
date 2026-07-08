import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileText } from "lucide-react";

interface ReportPreviewProps {
  /** 已渲染的 Markdown 内容（占位符已替换为实际值） */
  content: string;
}

/**
 * 报告预览面板
 *
 * - 简单渲染：把 Markdown 文本原样展示在等宽字体区域内
 * - 不做语法高亮 / 解析（保持简单，避免引入额外依赖）
 * - 空内容时显示占位提示
 */
export function ReportPreview({ content }: ReportPreviewProps) {
  return (
    <Card className="h-full" data-testid="report-preview">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5 text-xs font-medium">
          <FileText className="h-3.5 w-3.5" />
          预览
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[360px] rounded-md border border-border bg-muted/30 p-3">
          {content.trim() ? (
            <pre
              className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed"
              data-testid="preview-content"
            >
              {content}
            </pre>
          ) : (
            <p className="py-8 text-center text-[11px] text-muted-foreground" data-testid="preview-empty">
              （暂无内容）
            </p>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
