/**
 * 报告相关类型定义（M3-C 报告生成）
 */

/** 报告类型 */
export type ReportType = "weekly" | "monthly" | "yearly" | "risk" | "adhoc";

/** 报告类型中文标签（Record<string, string> 以兼容后端可能返回的未知类型） */
export const REPORT_TYPE_LABELS: Record<string, string> = {
  weekly: "周报",
  monthly: "月报",
  yearly: "年报",
  risk: "风险扫描",
  adhoc: "临时",
};

/** 报告状态 */
export type ReportStatus = "draft" | "final" | "archived";

/** 报告状态中文标签（Record<string, string> 以兼容后端可能返回的未知状态） */
export const REPORT_STATUS_LABELS: Record<string, string> = {
  draft: "草稿",
  final: "已定稿",
  archived: "已归档",
};

/** 报告状态 Badge 颜色 */
export const REPORT_STATUS_COLORS: Record<string, string> = {
  draft: "bg-amber-100 text-amber-700 border-amber-200",
  final: "bg-emerald-100 text-emerald-700 border-emerald-200",
  archived: "bg-slate-100 text-slate-600 border-slate-200",
};

/** 报告 DTO */
export interface Report {
  id: string;
  project_id?: string | null;
  report_type: ReportType | string;
  period_start: string;
  period_end: string;
  file_path?: string | null;
  content_md?: string | null;
  ai_polished: number;
  generated_at: string;
  status?: ReportStatus | string | null;
}

/** 创建报告输入 */
export interface ReportInput {
  project_id?: string | null;
  report_type: ReportType | string;
  period_start: string;
  period_end: string;
  file_path?: string | null;
  content_md?: string | null;
  status?: ReportStatus | string | null;
}

/** 更新报告输入（允许修改 file_path / content_md / status） */
export interface ReportUpdateInput {
  file_path?: string | null;
  content_md?: string | null;
  status?: ReportStatus | string | null;
}

/** 报告查询过滤 */
export interface ReportFilter {
  report_type?: ReportType | string | null;
  project_id?: string | null;
  since?: string | null;
  until?: string | null;
  status?: ReportStatus | string | null;
  limit?: number | null;
}

/** 报告渲染输入 */
export interface ReportRenderInput {
  project_id?: string | null;
  report_type: ReportType | string;
  period_start: string;
  period_end: string;
  template: string;
  values?: Record<string, string | number | boolean | null>;
  status?: ReportStatus | string | null;
}

/** 报告统计 */
export interface ReportStats {
  total: number;
  by_type: Record<string, number>;
}

/** 占位符定义 */
export interface Placeholder {
  key: string;
  label: string;
  category: string;
}
