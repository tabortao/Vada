/**
 * TemplateManagerTab — 报告模板管理（v2.5.0 / T-1029）
 *
 * - 4 套模板（周 / 月 / 年 / 临时 + 风险扫描）
 * - 用户可编辑、恢复默认
 * - 模板存 localStorage（`vada.report.templates.<type>`），关闭再开仍保留
 * - 「重置默认」→ 弹 ConfirmDialog 二次确认
 *
 * 设计原则：
 * - 不引入新依赖：继续用 <Textarea> + lib/report 的 `renderTemplate` 预览
 * - 占位符检测：右上角 Badge 显示当前模板用了多少个 {{key}}
 */

import { useEffect, useMemo, useState } from "react";
import { Loader2, RotateCcw, Save } from "lucide-react";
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
  defaultTemplates,
  extractPlaceholderKeys,
  renderTemplate,
} from "@/lib/report";

interface TemplateManagerTabProps {
  /** 占位符列表（来自后端） */
  placeholders: Placeholder[];
  /** 自定义类名 */
  className?: string;
}

const TEMPLATE_TYPES: ReportType[] = ["weekly", "monthly", "yearly", "adhoc"];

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
  const [showPreview, setShowPreview] = useState(true);

  const current = templates[activeType];
  const usedKeys = useMemo(() => extractPlaceholderKeys(current), [current]);
  // 预览：把模板用空字符串渲染（保留 key 列表），方便用户看结构
  const previewContent = useMemo(
    () => renderTemplate(current, {}),
    [current],
  );

  // 切类型 → 重置预览开关（UX：避免用户忘掉预览开着）
  useEffect(() => {
    setShowPreview(true);
  }, [activeType]);

  function handleInsert(key: string) {
    setTemplates((prev) => ({
      ...prev,
      [activeType]: `${prev[activeType]}\n{{${key}}}`,
    }));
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
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <Badge variant="outline" className="text-[10px]" data-testid="template-used">
              {usedKeys.length} 占位符
            </Badge>
            <span>
              {current.length} 字符 · {activeType === "weekly" ? "周报" : activeType === "monthly" ? "月报" : activeType === "yearly" ? "年报" : "临时"}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div
            className={`grid gap-3 ${showPreview ? "lg:grid-cols-3" : "grid-cols-1"}`}
          >
            <div>
              <PlaceholderPicker placeholders={placeholders} onInsert={handleInsert} />
            </div>
            <div className={showPreview ? "" : "col-span-1"}>
              <Textarea
                value={current}
                onChange={(e) => handleChange(e.target.value)}
                placeholder="编辑 Markdown 模板，可使用 {{占位符}}…"
                rows={20}
                className="font-mono text-[11px] leading-relaxed"
                data-testid="template-textarea"
              />
            </div>
            {showPreview ? (
              <div>
                <ReportPreview content={previewContent} />
              </div>
            ) : null}
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>预览开关：</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 text-[10px]"
              onClick={() => setShowPreview((v) => !v)}
              data-testid="template-toggle-preview"
            >
              {showPreview ? "隐藏预览" : "显示预览"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
