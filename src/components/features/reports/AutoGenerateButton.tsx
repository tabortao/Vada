import { useEffect, useState } from "react";

import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { useAutoGenerateReport } from "@/hooks/useReports";
import type { ProjectScope, Report, ReportType } from "@/types/report";

interface AutoGenerateButtonProps {
  /** 报告类型（weekly / monthly / yearly / adhoc） */
  reportType: ReportType;
  /** 当前选中的时间范围 */
  range: { start: string; end: string; key?: string } | null;
  /** 模板正文（带 {{占位符}}） */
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
 * AI 一键生成报告按钮（v2.4.0 / T-1027；v2.5.2 / T-1033 接收 scope）
 *
 * - 状态机：idle → confirm → loading → success/error
 * - 点击后弹 `useConfirm` 自定义确认框（v2.3.0 能力）
 * - 确认 → 调 `useAutoGenerateReport.run(...)` 触发后端 aggregate + 扁平化 + render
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
  const confirm = useConfirm();
  const { run, isPending, error: mutError } = useAutoGenerateReport();

  const errMsg = error ?? (mutError ? (mutError as Error).message : null);

  // 失败时同时弹 toast（v2.5.0 hotfix：用户反馈按钮下方的红字太小看漏了）
  useEffect(() => {
    if (errMsg) toast.error("AI 自动生成失败：" + errMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errMsg]);

  const disabled = !range || !template.trim() || isPending;

  async function handleClick() {
    if (!range) return;
    setError(null);
    const ok = await confirm({
      title: "AI 自动生成",
      description: `将根据 ${range.start} ~ ${range.end} 周期内数据，按模板生成${labelOf(reportType)}，并覆盖当前编辑器内容。\n\n确认继续？`,
      confirmText: "开始生成",
      cancelText: "取消",
    });
    if (!ok) return;
    // v2.5.2 / T-1033：把 scope 转换为 project_id 传给后端
    const projectId = scope.kind === "project" ? scope.project_id : null;
    try {
      const report = await run({
        input: {
          project_id: projectId,
          report_type: reportType,
          period_start: range.start,
          period_end: range.end,
        },
        template,
        status: "draft",
      });
      onSuccess?.(report);
    } catch (e) {
      setError((e as Error).message ?? "生成失败");
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="default"
        className="h-7 text-[11px]"
        onClick={handleClick}
        disabled={disabled}
        data-testid="auto-generate"
        data-state={isPending ? "loading" : errMsg ? "error" : "idle"}
        data-scope={scope.kind}
        data-project-id={scope.kind === "project" ? scope.project_id : ""}
      >
        {isPending ? (
          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
        ) : (
          <Sparkles className="mr-1 h-3 w-3" />
        )}
        {isPending ? "生成中…" : "AI 自动生成"}
      </Button>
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
