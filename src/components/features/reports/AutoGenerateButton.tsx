import { useEffect, useState } from "react";

import { FileText, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAiGenerateReport, useAutoGenerateReport } from "@/hooks/useReports";
import { loadAiPrompt } from "@/lib/report";
import { cn } from "@/lib/cn";
import type { ProjectScope, Report, ReportType } from "@/types/report";

/**
 * v2.5.6 / T-1039：报告生成模式
 *
 * - `template`：模板生成（后端做占位符替换，不调 LLM；快、确定性强）
 * - `ai`：AI 真生成（后端调 LLM；慢、依赖 AI 供应商配置 + 网络）
 *
 * v2.5.7 / T-1042：两种模式**统一使用同色**按钮（variant="default"），
 * 仅靠图标 + 文案区分；AI 模式额外加渐变背景高亮，避免视觉权重误导。
 */
export type GenerationMode = "template" | "ai";

interface AutoGenerateButtonProps {
  /** 报告类型（weekly / monthly / yearly / adhoc） */
  reportType: ReportType;
  /** 当前选中的时间范围 */
  range: { start: string; end: string; key?: string } | null;
  /** 模板正文（带 {{占位符}}；template 模式用） */
  template: string;
  /** 成功后回调（弹出预览） */
  onSuccess?: (report: Report) => void;
  /**
   * v2.5.2 / T-1033：项目范围（全部项目 / 具体项目）
   * - 默认 { kind: "all" } → 全局聚合（project_id = null）
   * - { kind: "project", project_id } → 项目聚合（传 project_id）
   * - 必须从父组件传入，否则永远走全局（v2.5.0 已知 bug 已修复）
   */
  scope?: ProjectScope;
}

/**
 * AI 一键生成报告按钮（v2.4.0 / T-1027；v2.5.2 / T-1033 接收 scope；
 * v2.5.6 / T-1039 加 AI/模板模式切换；v2.5.7 / T-1042 按钮统一同色）
 *
 * - 状态机：idle → confirm → loading → success/error
 * - 点击后弹 `useConfirm` 自定义确认框（v2.3.0 能力）
 * - 确认 → 按当前 mode 触发：
 *   - template 模式：useAutoGenerateReport（aggregate + 扁平化 + render）
 *   - ai 模式：useAiGenerateReport（后端调 LLM 真生成）
 * - 成功 → 触发 onSuccess（父组件弹预览）
 * - 失败 → toast.error（更显眼；同时下方红字 fallback）
 */
export function AutoGenerateButton({
  reportType,
  range,
  template,
  onSuccess,
  scope = { kind: "all" },
}: AutoGenerateButtonProps) {
  const [error, setError] = useState<string | null>(null);
  // v2.5.6 / T-1039：默认走模板生成（保留旧行为；用户主动切到 AI）
  const [mode, setMode] = useState<GenerationMode>("template");
  const confirm = useConfirm();
  const { run: runTemplate, isPending: isTplPending, error: tplError } =
    useAutoGenerateReport();
  const { run: runAi, isPending: isAiPending, error: aiError } =
    useAiGenerateReport();

  const isPending = isTplPending || isAiPending;
  const mutError = tplError ?? aiError;
  const errMsg = error ?? (mutError ? (mutError as Error).message : null);

  // 失败时同时弹 toast（v2.5.0 hotfix：用户反馈按钮下方的红字太小看漏了）
  useEffect(() => {
    if (errMsg) {
      const prefix = mode === "ai" ? "AI 真生成失败：" : "模板生成失败：";
      toast.error(prefix + errMsg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errMsg]);

  const disabled = !range || isPending;

  async function handleClick() {
    if (!range) return;
    setError(null);
    const modeLabel = mode === "ai" ? "AI 真生成" : "模板生成";
    const ok = await confirm({
      title: modeLabel,
      description:
        mode === "ai"
          ? `将根据 ${range.start} ~ ${range.end} 周期内数据，调用 LLM 生成${labelOf(reportType)}。\n\n` +
            `AI 真生成 vs 模板生成：\n` +
            `• LLM 基于真实数据自由发挥，重点提炼、洞察总结\n` +
            `• 适合需要自然语言表达的场景（客户汇报 / 领导沟通）\n` +
            `• 依赖网络 + AI 供应商配置，可能耗时数秒到数分钟\n\n` +
            `确认继续？`
          : `将根据 ${range.start} ~ ${range.end} 周期内数据，按模板生成${labelOf(reportType)}。\n\n` +
            `模板生成 vs AI 真生成：\n` +
            `• 模板生成：按预设结构 + 占位符机械替换\n` +
            `• 数据准确、结构稳定，但缺乏总结性\n` +
            `• 适合结构化归档（数据库、索引）\n\n` +
            `确认继续？`,
      confirmText: mode === "ai" ? "开始 AI 生成" : "开始生成",
      cancelText: "取消",
    });
    if (!ok) return;
    // v2.5.2 / T-1033：把 scope 转换为 project_id 传给后端
    const projectId = scope.kind === "project" ? scope.project_id : null;
    try {
      let report: Report;
      if (mode === "ai") {
        // AI 真生成：从 localStorage 加载 user_prompt（用户在「模板管理 → AI 提示词」维护）
        const userPrompt = loadAiPrompt(reportType);
        report = await runAi({
          input: {
            project_id: projectId,
            report_type: reportType,
            period_start: range.start,
            period_end: range.end,
          },
          user_prompt: userPrompt,
          status: "draft",
        });
      } else {
        report = await runTemplate({
          input: {
            project_id: projectId,
            report_type: reportType,
            period_start: range.start,
            period_end: range.end,
          },
          template,
          status: "draft",
        });
      }
      onSuccess?.(report);
    } catch (e) {
      setError((e as Error).message ?? "生成失败");
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {/* v2.5.6 / T-1039：模板 vs AI 模式切换 */}
        <Select
          value={mode}
          onValueChange={(v) => setMode(v as GenerationMode)}
        >
          <SelectTrigger
            className="h-7 w-[120px] text-[11px]"
            data-testid="generation-mode"
            data-mode={mode}
          >
            <SelectValue placeholder="生成模式" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="template" data-testid="generation-mode-template">
              模板生成
            </SelectItem>
            <SelectItem value="ai" data-testid="generation-mode-ai">
              AI 生成
            </SelectItem>
          </SelectContent>
        </Select>
        {/*
         * v2.5.7 / T-1042：两种模式统一用 default variant（v2.5.6 模板用 secondary 更弱，AI 用 default 更亮，
         * 视觉权重不一致；用户反馈希望颜色一致 — 区分靠图标 + 文案）
         * AI 模式额外加渐变背景高亮（不破坏同色但有 AI 标识）
         */}
        <Button
          type="button"
          size="sm"
          variant="default"
          className={cn(
            "h-7 text-[11px] font-medium",
            mode === "ai" &&
              "bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 text-white shadow-sm hover:from-violet-600 hover:via-purple-600 hover:to-fuchsia-600",
          )}
          onClick={handleClick}
          disabled={disabled}
          data-testid="auto-generate"
          data-state={isPending ? "loading" : errMsg ? "error" : "idle"}
          data-scope={scope.kind}
          data-project-id={scope.kind === "project" ? scope.project_id : ""}
          data-mode={mode}
        >
          {isPending ? (
            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
          ) : mode === "ai" ? (
            <Sparkles className="mr-1 h-3 w-3" />
          ) : (
            <FileText className="mr-1 h-3 w-3" />
          )}
          {isPending
            ? "生成中…"
            : mode === "ai"
              ? "AI 生成"
              : "模板生成"}
        </Button>
      </div>
      {errMsg && (
        <div
          className="max-w-[280px] rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1 text-[10px] text-destructive"
          data-testid="auto-generate-error"
        >
          {errMsg}
        </div>
      )}
    </div>
  );
}

function labelOf(t: ReportType): string {
  switch (t) {
    case "weekly":
      return "周报";
    case "monthly":
      return "月报";
    case "yearly":
      return "年报";
    default:
      return "临时报告";
  }
}
