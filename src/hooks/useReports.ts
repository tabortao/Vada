import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { call } from "@/lib/tauri";
import type {
  Placeholder,
  Report,
  ReportFilter,
  ReportInput,
  ReportRenderInput,
  ReportStats,
  ReportUpdateInput,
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reports"] });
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
