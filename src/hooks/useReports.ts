import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { call } from "@/lib/tauri";
import { aggregateToValues } from "@/lib/report";
import type {
  AiGenerateParams,
  Placeholder,
  Report,
  ReportAggregate,
  ReportAggregateInput,
  ReportAiInput,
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
    onSuccess: (r) => {
      // v2.5.7 / T-1045：渲染完成后立刻让 content 缓存失效，
      // 避免 ReportViewer 拿到老 .md 内容（之前必须切走再回来才更新）
      qc.invalidateQueries({ queryKey: ["reports", "content", r.id] });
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

/**
 * v2.5.6 / T-1039：AI 真生成报告（区别于 `useAutoGenerateReport` 模板生成）
 *
 * **关键区别**：
 * - `useAutoGenerateReport` → 后端只做模板占位符替换（不调 LLM）
 * - `useAiGenerateReport`   → 后端真的会调 OpenAI 兼容 LLM 生成报告内容
 *
 * 工作流：
 * 1. 调后端 `report_ai_generate`（内部会：aggregate 拉数据 → 拼 prompt → 调 LLM → 写盘入库）
 * 2. 后端用 `user_prompt` 里的 `{{占位符}}` + 真实周期数据拼成最终 prompt
 * 3. LLM 输出清洗（去掉 ``` 围栏 / 首尾空白）后存为报告 .md
 *
 * 入参 `AiGenerateParams`：
 * - `input`：周期聚合输入（project_id / report_type / period_start / period_end）
 * - `user_prompt`：用户自定义 AI 提示词（已从 localStorage 加载）
 *
 * 调用方在调用前需用 `loadAiPrompt(type)` 加载 user_prompt，本 hook 不再嵌套读取副作用。
 */
export function useAiGenerateReport() {
  const qc = useQueryClient();
  const aiMut = useMutation({
    mutationFn: (input: ReportAiInput) =>
      call<Report>("report_ai_generate", { input }),
    onSuccess: (report) => {
      // v2.5.7 / T-1045：AI 生成后立刻让 content 缓存失效，
      // 避免「模板生成后再 AI 生成但 ReportViewer 还显示模板生成的旧内容」
      // 这个 bug 的根因是 useReportContent 有 30s staleTime，没显式 invalidate 就不会重新拉
      qc.invalidateQueries({ queryKey: ["reports", "content", report.id] });
      // 跟 useAutoGenerateReport 一致：刷历史列表 + 统计 + 缓存当前报告
      qc.invalidateQueries({ queryKey: ["reports", "list"] });
      qc.invalidateQueries({ queryKey: ["reports", "stats"] });
      qc.setQueryData(["reports", "get", report.id], report);
    },
  });

  return {
    /**
     * 触发 AI 真生成（后端调 LLM）
     *
     * 与 `useAutoGenerateReport.run` 的 API 形式对称，方便上层 AutoGenerateButton 切换模式。
     */
    run: async (params: AiGenerateParams): Promise<Report> => {
      const projectId = params.input.project_id ?? null;
      const report = await aiMut.mutateAsync({
        project_id: projectId,
        report_type: params.input.report_type,
        period_start: params.input.period_start,
        period_end: params.input.period_end,
        user_prompt: params.user_prompt,
        status: params.status ?? "draft",
      });
      return report;
    },
    isPending: aiMut.isPending,
    error: aiMut.error,
  };
}
