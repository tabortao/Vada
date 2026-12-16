/**
 * TemplateManagerTab — 报告模板管理（v2.5.5 / T-1038 重构 → v2.5.6 / T-1039 加 AI 提示词 Tab）
 *
 * 4 套模板（周 / 月 / 年 / 临时 + 风险扫描）
 *
 * **v2.5.5 (T-1038) 重大重构**：
 * - 从 2 列布局（编辑 + 预览可切换）重构为 3 个独立 Tabs：
 *   - 「预览」：默认 tab，把当前模板用空字符串渲染（保留 key 列表），方便用户看结构
 *   - 「源码」：Textarea 编辑 Markdown；只读预览中点「编辑」跳转过来
 *   - 「占位符」：所有可用的 `{{key}}` 列表（含 v2.5.5 新增的收件箱 / 用时占比等），可点击插入到源码
 * - 占位符列表来自后端 `available_placeholders`；不存在则提示「未加载」
 *
 * **v2.5.6 (T-1039) 新增 AI 提示词 Tab**：
 * - 4 套报告类型（周/月/年/临时）各对应一套 AI 提示词
 * - 用户可在 UI 编辑（Textarea），存 localStorage
 * - 「恢复默认」按钮调 `clearAiPrompt` + 重新加载 `defaultAiPrompts[type]`
 * - AI 提示词支持 `{{报告周期}}` 等占位符；后端会先填好再喂 LLM
 *
 * 设计原则：
 * - 不引入新依赖：继续用 `<Textarea>` + lib/report 的 `renderTemplate` 预览
 * - 占位符检测：右上角 Badge 显示当前模板用了多少个 {{key}}
 * - localStorage 持久化：
 *   - 模板：`vada.report.templates.<type>`
 *   - AI 提示词：`vada.report.ai_prompts.<type>`
 * - 「重置默认」→ 弹 ConfirmDialog 二次确认
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Edit3, Eye, Hash, Loader2, RotateCcw, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { ReportPreview } from "./ReportPreview";
import { PlaceholderPicker } from "./PlaceholderPicker";
import {
  REPORT_TYPE_LABELS,
  type Placeholder,
  type ReportType,
} from "@/types/report";
import {
  clearAiPrompt,
  defaultAiPrompts,
  defaultTemplates,
  extractPlaceholderKeys,
  loadAiPrompt,
  saveAiPrompt,
} from "@/lib/report";

interface TemplateManagerTabProps {
  /** 占位符列表（来自后端 `available_placeholders`） */
  placeholders: Placeholder[];
  /** 自定义类名 */
  className?: string;
}

const TEMPLATE_TYPES: ReportType[] = ["weekly", "monthly", "yearly", "adhoc"];

/** v2.5.5：Tab 固定 id（v2.41.0 起占位符 Tab 改为源码态侧边变量面板） */
const TAB_PREVIEW = "preview";
const TAB_SOURCE = "source";
/** v2.5.6 / T-1039：AI 提示词编辑 Tab */
const TAB_AI_PROMPT = "ai-prompt";

/** localStorage key 模板前缀 */
const STORAGE_PREFIX = "vada.report.templates.";

/** 读取指定类型的当前模板（localStorage → 默认模板） */
function loadTemplate(type: ReportType): string {
  try {
    const stored = localStorage.getItem(STORAGE_PREFIX + type);
    if (stored != null) return stored;
  } catch {
    // 隐私模式 / 配额满 → 静默回退
  }
  return defaultTemplates[type];
}

/** 写入 localStorage */
function saveTemplate(type: ReportType, content: string): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + type, content);
  } catch (e) {
    toast.error("保存失败：" + (e as Error).message);
  }
}

/**
 * 报告模板管理 Tab
 *
 * @example
 * <TemplateManagerTab placeholders={placeholders} />
 */
export function TemplateManagerTab({
  placeholders,
  className,
}: TemplateManagerTabProps) {
  const confirm = useConfirm();
  const [activeType, setActiveType] = useState<ReportType>("weekly");
  const [templates, setTemplates] = useState<Record<ReportType, string>>(() => ({
    weekly: loadTemplate("weekly"),
    monthly: loadTemplate("monthly"),
    yearly: loadTemplate("yearly"),
    adhoc: loadTemplate("adhoc"),
    risk: loadTemplate("risk"),
  }));
  // v2.5.5：默认 Tab = 预览
  const [activeTab, setActiveTab] = useState<string>(TAB_PREVIEW);
  // v2.41.0：源码态右侧「可用变量」面板折叠状态（默认展开）
  const [showPlaceholderPanel, setShowPlaceholderPanel] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // v2.5.6 / T-1039：4 套 AI 提示词 state（与 templates 一样按 type 存，初始化从 localStorage 加载）
  const [aiPrompts, setAiPrompts] = useState<Record<ReportType, string>>(() => ({
    weekly: loadAiPrompt("weekly"),
    monthly: loadAiPrompt("monthly"),
    yearly: loadAiPrompt("yearly"),
    adhoc: loadAiPrompt("adhoc"),
    risk: loadAiPrompt("risk"),
  }));
  const currentAiPrompt = aiPrompts[activeType];

  const current = templates[activeType];
  const usedKeys = useMemo(() => extractPlaceholderKeys(current), [current]);
  // v2.41.0：预览保留原始 `{{key}}` 标记，交给 ReportPreview 高亮成变量胶囊
  const previewContent = current;
  // v2.5.6：AI 提示词里也用 extractPlaceholderKeys 检测用了多少占位符
  const aiPromptUsedKeys = useMemo(
    () => extractPlaceholderKeys(currentAiPrompt),
    [currentAiPrompt],
  );

  // 切类型 → 重置 Tab 到「预览」（UX：避免用户忘掉预览开着）
  useEffect(() => {
    setActiveTab(TAB_PREVIEW);
  }, [activeType]);

  /**
   * 插入占位符（v2.41.0：源码态插入到光标位置；其他 Tab 追加到末尾并跳到源码）
   */
  function handleInsert(key: string) {
    const token = `{{${key}}}`;
    const ta = textareaRef.current;
    // 仅在用户确实定位过光标（非初始 0/0 或仍聚焦）时插入光标处，否则追加到末尾
    const hasCursor =
      !!ta &&
      (ta.selectionStart !== 0 ||
        ta.selectionEnd !== 0 ||
        document.activeElement === ta);
    if (activeTab === TAB_SOURCE && ta && hasCursor) {
      const start = ta.selectionStart ?? current.length;
      const end = ta.selectionEnd ?? current.length;
      const next = current.slice(0, start) + token + current.slice(end);
      setTemplates((prev) => ({ ...prev, [activeType]: next }));
      return;
    }
    setTemplates((prev) => ({
      ...prev,
      [activeType]: `${prev[activeType]}\n${token}`,
    }));
    // 插入占位符后自动跳到「源码」Tab，方便用户继续编辑
    setActiveTab(TAB_SOURCE);
  }

  function handleSave() {
    saveTemplate(activeType, current);
    toast.success("模板已保存");
  }

  async function handleReset() {
    const ok = await confirm({
      title: "恢复默认模板？",
      description: `将覆盖「${REPORT_TYPE_LABELS[activeType]}」当前编辑内容为内置默认模板。此操作不可撤销。`,
      variant: "danger",
      confirmText: "确认恢复",
    });
    if (!ok) return;
    setTemplates((prev) => ({
      ...prev,
      [activeType]: defaultTemplates[activeType],
    }));
    saveTemplate(activeType, defaultTemplates[activeType]);
    toast.success("已恢复默认模板");
  }

  function handleChange(value: string) {
    setTemplates((prev) => ({ ...prev, [activeType]: value }));
  }

  // v2.5.6 / T-1039：AI 提示词相关 handlers
  function handleAiPromptChange(value: string) {
    setAiPrompts((prev) => ({ ...prev, [activeType]: value }));
  }

  function handleSaveAiPrompt() {
    saveAiPrompt(activeType, currentAiPrompt);
    toast.success("AI 提示词已保存");
  }

  async function handleResetAiPrompt() {
    const ok = await confirm({
      title: "恢复默认 AI 提示词？",
      description: `将覆盖「${REPORT_TYPE_LABELS[activeType]}」当前 AI 提示词为内置默认提示词。此操作不可撤销。`,
      variant: "danger",
      confirmText: "确认恢复",
    });
    if (!ok) return;
    // 1. 删 localStorage（让下次 loadAiPrompt 回退到 default）
    clearAiPrompt(activeType);
    // 2. state 重置
    setAiPrompts((prev) => ({
      ...prev,
      [activeType]: defaultAiPrompts[activeType],
    }));
    toast.success("已恢复默认 AI 提示词");
  }

  return (
    <div className={className ?? "space-y-3"} data-testid="template-manager-tab">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              报告模板管理
            </CardTitle>
            <div className="flex items-center gap-2">
              <Select
                value={activeType}
                onValueChange={(v) => setActiveType(v as ReportType)}
              >
                <SelectTrigger
                  className="h-7 w-[120px] text-[11px]"
                  data-testid="template-type-select"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEMPLATE_TYPES.map((t) => (
                    <SelectItem
                      key={t}
                      value={t}
                      data-testid={`template-type-${t}`}
                    >
                      {REPORT_TYPE_LABELS[t] ?? t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px]"
                onClick={handleReset}
                data-testid="template-reset"
              >
                <RotateCcw className="mr-1 h-3 w-3" />
                恢复默认
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 text-[11px]"
                onClick={handleSave}
                data-testid="template-save"
              >
                <Save className="mr-1 h-3 w-3" />
                保存
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground tabular-nums">
            <Badge variant="outline" className="text-[10px] tabular-nums" data-testid="template-used">
              {usedKeys.length} 占位符
            </Badge>
            <span>
              {current.length} 字符 · {REPORT_TYPE_LABELS[activeType] ?? activeType}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {/* v2.5.5 (T-1038)：3 个独立 Tabs（默认「预览」；v2.41.0 占位符改为源码态侧边面板） */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList data-testid="template-tabs">
              <TabsTrigger
                value={TAB_PREVIEW}
                className="h-7 text-[11px]"
                data-testid="template-tab-preview"
              >
                <Eye className="mr-1 h-3 w-3" />
                预览
              </TabsTrigger>
              <TabsTrigger
                value={TAB_SOURCE}
                className="h-7 text-[11px]"
                data-testid="template-tab-source"
              >
                <Edit3 className="mr-1 h-3 w-3" />
                源码
              </TabsTrigger>
              {/* v2.5.6 / T-1039：AI 提示词编辑 Tab */}
              <TabsTrigger
                value={TAB_AI_PROMPT}
                className="h-7 text-[11px]"
                data-testid="template-tab-ai-prompt"
              >
                <Sparkles className="mr-1 h-3 w-3" />
                AI 提示词
              </TabsTrigger>
            </TabsList>

            {/* 预览 Tab：默认 Tab；v2.41.0 去掉重复次级编辑栏 + 内层边框，占位符高亮 */}
            <TabsContent
              value={TAB_PREVIEW}
              className="mt-2"
              data-testid="template-preview-pane"
            >
              <div className="max-h-[560px] overflow-y-auto rounded-lg bg-secondary/20 p-4">
                <ReportPreview
                  content={previewContent}
                  embedded
                  highlightPlaceholders
                />
              </div>
            </TabsContent>

            {/* 源码 Tab：Textarea + 右侧可折叠「可用变量」面板（v2.41.0） */}
            <TabsContent
              value={TAB_SOURCE}
              className="mt-2"
              data-testid="template-source-pane"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[10px] text-muted-foreground">
                  源码编辑 · 点击右侧变量插入到光标位置
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[10px]"
                  onClick={() => setShowPlaceholderPanel((v) => !v)}
                  data-testid="toggle-placeholder-panel"
                >
                  <Hash className="mr-1 h-3 w-3" />
                  {showPlaceholderPanel
                    ? "隐藏变量"
                    : `可用变量（${placeholders.length}）`}
                </Button>
              </div>
              <div
                className={
                  showPlaceholderPanel
                    ? "grid gap-3 md:grid-cols-[minmax(0,1fr)_240px]"
                    : "grid gap-3"
                }
              >
                <Textarea
                  ref={textareaRef}
                  value={current}
                  onChange={(e) => handleChange(e.target.value)}
                  placeholder="编辑 Markdown 模板，可使用 {{占位符}}…"
                  rows={20}
                  className="font-mono text-[11px] leading-relaxed"
                  data-testid="template-textarea"
                />
                {showPlaceholderPanel ? (
                  <div
                    className="rounded-lg border border-border/60 bg-secondary/20 p-2"
                    data-testid="template-placeholder-side-panel"
                  >
                    {placeholders.length === 0 ? (
                      <div
                        className="flex h-[200px] flex-col items-center justify-center gap-2 text-[11px] text-muted-foreground"
                        data-testid="template-placeholders-loading"
                      >
                        <Loader2 className="h-4 w-4 animate-spin" />
                        正在从后端加载占位符列表…
                      </div>
                    ) : (
                      <PlaceholderPicker
                        placeholders={placeholders}
                        onInsert={handleInsert}
                      />
                    )}
                  </div>
                ) : null}
              </div>
            </TabsContent>

            {/* v2.5.6 / T-1039：AI 提示词 Tab — 自定义 LLM 提示词（喂给 report_ai_generate） */}
            <TabsContent
              value={TAB_AI_PROMPT}
              className="mt-2"
              data-testid="template-ai-prompt-pane"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                  <Badge
                    variant="outline"
                    className="text-[10px]"
                    data-testid="ai-prompt-used"
                  >
                    {aiPromptUsedKeys.length} 占位符
                  </Badge>
                  <span>
                    支持 <code className="rounded bg-muted px-1">{"{{报告周期}}"}</code> 等占位符；后端会先填好再调 LLM
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px]"
                    onClick={handleResetAiPrompt}
                    data-testid="ai-prompt-reset"
                  >
                    <RotateCcw className="mr-1 h-3 w-3" />
                    恢复默认
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-[11px]"
                    onClick={handleSaveAiPrompt}
                    data-testid="ai-prompt-save"
                  >
                    <Save className="mr-1 h-3 w-3" />
                    保存
                  </Button>
                </div>
              </div>
              <Textarea
                value={currentAiPrompt}
                onChange={(e) => handleAiPromptChange(e.target.value)}
                placeholder={`输入 AI 生成「${REPORT_TYPE_LABELS[activeType] ?? activeType}」的提示词，支持 {{占位符}}…`}
                rows={18}
                className="font-mono text-[11px] leading-relaxed"
                data-testid="ai-prompt-textarea"
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
