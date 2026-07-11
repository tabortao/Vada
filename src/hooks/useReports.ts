import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { call } from "@/lib/tauri";
import { aggregateToValues } from "@/lib/report";
import type {
  Placeholder,
  Report,
  ReportAggregate,
  ReportAggregateInput,
  ReportAutoInput,
  ReportContent,
  ReportFilter,
  ReportInput,
  ReportRenderInput,
  ReportStats,
  ReportUpdateInput,
  ReportVersion,
} from "@/types/report";

/** 列出报告 */
export function useReportList(filter: ReportFilter = {}) {
  return useQuery({
    queryKey: ["reports", "list", filter],
    queryFn: () => call<Report[]>("report_list", { filter }),
  });
}

/** 按 ID 获取 */
export function useReportGet(id: string | undefined) {
  return useQuery({
    queryKey: ["reports", "get", id],
    queryFn: () => call<Report>("report_get", { id: id! }),
    enabled: !!id,
  });
}

/** 报告统计 */
export function useReportStats() {
  return useQuery({
    queryKey: ["reports", "stats"],
    queryFn: () => call<ReportStats>("report_stats"),
  });
}

/** 可用占位符 */
export function useReportPlaceholders() {
  return useQuery({
    queryKey: ["reports", "placeholders"],
    queryFn: () => call<Placeholder[]>("report_placeholders_list"),
    staleTime: 1000 * 60 * 60, // 1h 缓存
  });
}

/** 创建 */
export function useCreateReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReportInput) => call<Report>("report_create", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}

/** 渲染 + 入库（按 period 幂等） */
export function useRenderReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReportRenderInput) =>
      call<Report>("report_render", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}

/** 更新（按 ID） */
export function useUpdateReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ReportUpdateInput }) =>
      call<Report>("report_update", { id, input }),
    onSuccess: (r) => {
      // v2.5.2 / T-1034：同步 ["reports", "get", r.id] 缓存，避免下次 useReportGet 拿到旧数据
      qc.setQueryData(["reports", "get", r.id], r);
      // 让 list 列表刷新（status / updated_at 改变）
      qc.invalidateQueries({ queryKey: ["reports", "list"] });
      qc.invalidateQueries({ queryKey: ["reports", "stats"] });
    },
  });
}

/** 标记 AI 已润色 */
export function useMarkReportPolished() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<Report>("report_mark_polished", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}

/** 删除 */
export function useDeleteReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("report_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}

// =============================================================================
// T-1028 报告内容管理（v2.5.0：内容从 .md 文件读写 + 版本历史）
// =============================================================================

/** 读报告 .md 内容 */
export function useReportContent(id: string | undefined) {
  return useQuery({
    queryKey: ["reports", "content", id],
    queryFn: () => call<ReportContent>("report_get_content", { id: id! }),
    enabled: !!id,
    staleTime: 1000 * 30,
  });
}

/**
 * 自动保存：写 .md 文件 + 留版本快照（reason=edit）
 *
 * 用于 ReportViewer 的 2s 防抖自动保存场景。
 */
export function useUpdateReportContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, content_md }: { id: string; content_md: string }) =>
      call<Report>("report_update_content", { id, content_md }),
    onSuccess: (r) => {
      // 更新元数据缓存
      qc.setQueryData(["reports", "get", r.id], r);
      // 让 content 重新拉（清缓存拿最新）
      qc.invalidateQueries({ queryKey: ["reports", "content", r.id] });
      // 让历史列表刷新（updated_at 改变）
      qc.invalidateQueries({ queryKey: ["reports", "list"] });
    },
  });
}

/** 版本历史列表（DESC） */
export function useReportVersions(id: string | undefined) {
  return useQuery({
    queryKey: ["reports", "versions", id],
    queryFn: () => call<ReportVersion[]>("report_versions_list", { id: id! }),
    enabled: !!id,
  });
}

/** 恢复指定版本 */
export function useRestoreReportVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, version_id }: { id: string; version_id: string }) =>
      call<Report>("report_restore_version", { id, version_id }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["reports", "content", r.id] });
      qc.invalidateQueries({ queryKey: ["reports", "versions", r.id] });
      qc.setQueryData(["reports", "get", r.id], r);
    },
  });
}

// =============================================================================
// T-1027 自动汇总（v2.4.0）
// =============================================================================

/**
 * 按周期自动汇总任务 / 专注 / 能量 / 项目 / 收款数据
 *
 * - `input` 为 null/undefined 时不触发请求（enabled: false）
 * - 默认 30s 内不重新拉（staleTime）
 */
export function useReportAggregate(input: ReportAggregateInput | null | undefined) {
  return useQuery({
    queryKey: ["reports", "aggregate", input],
    queryFn: () => call<ReportAggregate>("report_aggregate", { input: input! }),
    enabled: !!input,
    staleTime: 1000 * 30,
  });
}

/**
 * AI 一键生成报告（先聚合 + 再渲染入库，按 period 幂等）
 *
 * 工作流：
 * 1. 调 `report_aggregate` 拉数据
 * 2. 调 `aggregateToValues` 扁平化（前端）—— 由调用方传入 values 或后端自动处理
 * 3. 调 `report_render` 渲染 + 幂等 upsert
 *
 * 入参 `ReportAutoInput` 包含 input（聚合参数）+ template（带占位符模板）+ status。
 * 后端 `report_render` 内部会用 `placeholders::render` 替换占位符。
 */
export function useAutoGenerateReport() {
  const qc = useQueryClient();
  const aggregateMut = useMutation({
    mutationFn: (input: ReportAggregateInput) =>
      call<ReportAggregate>("report_aggregate", { input }),
  });
  const renderMut = useMutation({
    mutationFn: (input: ReportRenderInput) =>
      call<Report>("report_render", { input }),
    onSuccess: (report) => {
      // 让历史列表 + 统计刷新
      qc.invalidateQueries({ queryKey: ["reports", "list"] });
      qc.invalidateQueries({ queryKey: ["reports", "stats"] });
      // 把刚生成的 report 缓存到 ["reports", "get", report.id]
      qc.setQueryData(["reports", "get", report.id], report);
    },
  });

  return {
    /** 触发 AI 自动生成：先 aggregate → flatten → render
     *
     * 修复 v2.5.0 关键 bug：之前直接把 `ReportAggregate` 整个结构体当 `values` 传给后端
     * `report_render`，但后端 `placeholders::render` 用 `Map<key, Value>` 替换 `{{key}}`。
     * 模板里是中文 key（`{{报告周期}}`），传过去的却是英文字段名（`report_type` /
     * `completed_tasks` 等），完全不匹配；Vec 字段还会被序列化为巨型 JSON 字符串。
     * 现在先在前端 `aggregateToValues` 扁平化成 `{报告周期, 项目名称, 完成率, ...}`。
     */
    run: async (params: ReportAutoInput): Promise<Report> => {
      // 1. 调后端聚合
      const aggregate = await aggregateMut.mutateAsync(params.input);
      // 2. 扁平化（中文 key → 标量值）
      const values = aggregateToValues(aggregate);
      // 3. 调后端渲染
      const report = await renderMut.mutateAsync({
        project_id: params.input.project_id ?? null,
        report_type: params.input.report_type,
        period_start: params.input.period_start,
        period_end: params.input.period_end,
        template: params.template,
        values,
        status: params.status ?? "draft",
      });
      return report;
    },
    isPending: aggregateMut.isPending || renderMut.isPending,
    error: aggregateMut.error ?? renderMut.error,
  };
}
