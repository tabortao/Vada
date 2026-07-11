import { useState } from "react";

import { Eye, EyeOff, FileText, Sparkles, Save, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  useRenderReport,
  useMarkReportPolished,
  useUpdateReportContent,
} from "@/hooks/useReports";
import { call } from "@/lib/tauri";
import { extractPlaceholderKeys, renderTemplate } from "@/lib/report";
import { PlaceholderPicker } from "./PlaceholderPicker";
import { ReportPreview } from "./ReportPreview";
import type { Placeholder, Report, ReportType } from "@/types/report";

interface ReportEditorProps {
  /** 当前报告类型（weekly / monthly / yearly / adhoc） */
  reportType: ReportType;
  /** 周期起止 */
  periodStart: string;
  periodEnd: string;
  /** 占位符列表（来自后端） */
  placeholders: Placeholder[];
  /** 已有的报告（用于编辑；首次创建为 undefined） */
  existing?: Report;
  /** 临时模板（新建时使用） */
  defaultTemplate?: string;
  /** 临时占位符值（来自父组件的 stats） */
  values?: Record<string, string | number | boolean | null>;
  /** 顶部标题 */
  title?: string;
}

/**
 * 报告编辑器（共用：周 / 月 / 年 / 临时）
 *
 * - 左侧：占位符面板（按 category 分组）
 * - 中间：Markdown 模板（Textarea，{{key}} 占位符）
 * - 右侧：渲染预览（替换后的最终内容）
 * - 顶部：保存 / 渲染 / AI 润色 按钮
 */
export function ReportEditor({
  reportType,
  periodStart,
  periodEnd,
  placeholders,
  existing,
  defaultTemplate,
  values = {},
  title,
}: ReportEditorProps) {
  const [template, setTemplate] = useState<string>(defaultTemplate ?? "");
  const [showPreview, setShowPreview] = useState(true);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const renderMut = useRenderReport();
  const updateContentMut = useUpdateReportContent();
  const markPolished = useMarkReportPolished();

  const usedKeys = extractPlaceholderKeys(template);
  const rendered = renderTemplate(template, values);

  function handleInsert(key: string) {
    setTemplate((t) => `${t}{{${key}}}`);
  }

  function handleSave() {
    if (!template.trim()) return;
    renderMut.mutate({
      project_id: existing?.project_id ?? null,
      report_type: reportType,
      period_start: periodStart,
      period_end: periodEnd,
      template,
      values,
      status: existing?.status ?? "draft",
    });
  }

  async function handleAiPolished() {
    setAiBusy(true);
    setAiError(null);
    try {
      const prompt =
        `你是项目经理助手，正在帮用户润色【${title ?? reportType}】报告。\n` +
        `以下是当前内容（已渲染占位符）：\n\n${rendered}\n\n` +
        `请基于以上内容，润色为更专业、清晰、简洁的版本（保留 Markdown 结构，2-3 段中文，不超过 400 字）。\n` +
        `要求：客观、专业、保持原意。`;
      const res = await call<{ reply: string }>("ai_chat", {
        input: {
          messages: [{ role: "user", content: prompt }],
        },
      });
      // 把 AI 润色后的内容写回 content_md
      const polished = res.reply;
      if (existing) {
        // 已有报告 → 走 update_content 写 .md + 留版本快照（reason=ai_polish）
        updateContentMut.mutate(
          { id: existing.id, content_md: polished },
          {
            onSuccess: () => {
              markPolished.mutate(existing.id);
            },
          },
        );
      } else {
        // 新建 → 先 render 保存，再 update_content 覆盖
        renderMut.mutate(
          {
            project_id: null,
            report_type: reportType,
            period_start: periodStart,
            period_end: periodEnd,
            template: "# 草稿",
            values: {},
            status: "draft",
          },
          {
            onSuccess: (r) => {
              // render 后再用 update_content 覆盖
              updateContentMut.mutate(
                { id: r.id, content_md: polished },
                {
                  onSuccess: () => {
                    markPolished.mutate(r.id);
                  },
                },
              );
            },
          },
        );
      }
    } catch (e) {
      setAiError((e as Error).message ?? "AI 调用失败");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <Card data-testid="report-editor">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <FileText className="h-4 w-4" />
            {title ?? "报告编辑器"}
          </CardTitle>
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <Badge variant="outline" className="text-[10px]">
              {periodStart} ~ {periodEnd}
            </Badge>
            {usedKeys.length > 0 && (
              <Badge variant="secondary" className="text-[10px]">
                已用 {usedKeys.length} 占位符
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="edit" className="w-full">
          <div className="mb-2 flex items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="edit" data-testid="tab-edit">
                编辑
              </TabsTrigger>
              <TabsTrigger value="preview" data-testid="tab-preview">
                预览
              </TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setShowPreview((v) => !v)}
                data-testid="toggle-preview"
              >
                {showPreview ? (
                  <EyeOff className="mr-1 h-3 w-3" />
                ) : (
                  <Eye className="mr-1 h-3 w-3" />
                )}
                {showPreview ? "隐藏预览" : "显示预览"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-[11px]"
                onClick={handleAiPolished}
                disabled={aiBusy}
                data-testid="ai-polish"
              >
                {aiBusy ? (
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="mr-1 h-3 w-3" />
                )}
                {aiBusy ? "润色中…" : "AI 润色"}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 text-[11px]"
                onClick={handleSave}
                disabled={renderMut.isPending}
                data-testid="save-report"
              >
                <Save className="mr-1 h-3 w-3" />
                {renderMut.isPending ? "保存中…" : "保存"}
              </Button>
            </div>
          </div>

          {aiError && (
            <div
              className="mb-2 rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1 text-[11px] text-destructive"
              data-testid="ai-error"
            >
              {aiError}
            </div>
          )}

          <TabsContent value="edit" className="mt-0">
            <div className={`grid gap-3 ${showPreview ? "lg:grid-cols-3" : "grid-cols-1"}`}>
              <div className="lg:col-span-1">
                <PlaceholderPicker placeholders={placeholders} onInsert={handleInsert} />
              </div>
              <div className={showPreview ? "lg:col-span-1" : "col-span-1"}>
                <Textarea
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                  placeholder="在此输入 Markdown 模板，可使用 {{占位符}} 引用数据…"
                  rows={18}
                  className="font-mono text-xs"
                  data-testid="template-textarea"
                />
              </div>
              {showPreview && (
                <div className="lg:col-span-1">
                  <ReportPreview content={rendered} />
                </div>
              )}
            </div>
          </TabsContent>
          <TabsContent value="preview" className="mt-0">
            <ReportPreview content={rendered} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
