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

/** 报告 DTO（v2.5.0 / T-1028：内容迁出 SQLite 到磁盘 .md 文件） */
export interface Report {
  id: string;
  project_id?: string | null;
  report_type: ReportType | string;
  period_start: string;
  period_end: string;
  /** v2.5.0：磁盘 .md 文件绝对路径（必填） */
  file_path: string;
  /** v2.5.0：文件字节数缓存（列表渲染用，避免 stat） */
  file_size?: number | null;
  /** v2.5.0：可读标题 */
  title?: string | null;
  ai_polished: number;
  generated_at: string;
  /** v2.5.0：最近一次内容修改时间 */
  updated_at?: string | null;
  status?: ReportStatus | string | null;
}

/** v2.5.0：报告内容 DTO（读 .md 文件返回） */
export interface ReportContent {
  report_id: string;
  content_md: string;
  file_size: number;
}

/** v2.5.0：报告版本快照 DTO */
export interface ReportVersion {
  id: string;
  report_id: string;
  content_md: string;
  reason: "initial" | "edit" | "ai_polish" | "restore";
  created_at: string;
  created_by?: "user" | "ai" | "system" | null;
}

/** v2.5.0：项目范围选择（全部项目 / 具体项目） */
export type ProjectScope =
  | { kind: "all" }
  | { kind: "project"; project_id: string };

/** 创建报告输入（向后兼容 content_md 字段） */
export interface ReportInput {
  project_id?: string | null;
  report_type: ReportType | string;
  period_start: string;
  period_end: string;
  file_path?: string | null;
  /** 向后兼容：create() 时必填；render() 时由 service 内部处理 */
  content_md?: string | null;
  status?: ReportStatus | string | null;
}

/** 更新报告输入（v2.5.0：仅允许改 title / status；内容改用 `report_update_content`） */
export interface ReportUpdateInput {
  title?: string | null;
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

// =============================================================================
// T-1027 自动汇总类型（v2.4.0）
// =============================================================================

/** 任务摘要（与后端 `db::models::report::TaskSummary` 对齐） */
export interface TaskSummary {
  id: string;
  title: string;
  project_id?: string | null;
  project_name?: string | null;
  status: string;
  priority: string;
  due_date?: string | null;
  completed_at?: string | null;
}

/** 项目摘要（与后端 `db::models::report::ProjectSummary` 对齐） */
export interface ProjectSummary {
  id: string;
  name: string;
  phase?: string | null;
  /** 项目完成率（0.0-100.0，全局历史完成率） */
  progress: number;
  /**
   * v2.5.4 (T-1037)：周期内完成的任务数
   *
   * 判定：status=done AND completed_at ∈ [period_start, period_end+1)
   */
  task_completed?: number;
  /**
   * v2.5.4 (T-1037)：周期内任务总数（已完成 + 进行中）
   */
  task_total?: number;
  /**
   * v2.5.4 (T-1037)：周期内专注分钟数（focus_sessions.duration_min SUM）
   */
  focus_minutes?: number;
  /**
   * v2.5.4 (T-1037)：专注占比 0.0-100.0
   *
   * - 全局模式：相对所有项目总专注（含收件箱）
   * - 单项目模式：恒为 100.0
   */
  focus_share?: number;
}

/** 自动汇总输入 */
export interface ReportAggregateInput {
  /** 关联项目 ID（None 表示全局） */
  project_id?: string | null;
  /** 报告类型（weekly / monthly / yearly / adhoc） */
  report_type: ReportType | string;
  /** 周期起始日期（YYYY-MM-DD） */
  period_start: string;
  /** 周期结束日期（YYYY-MM-DD） */
  period_end: string;
}

/** 自动汇总结果（与后端 `db::models::report::ReportAggregate` 对齐） */
export interface ReportAggregate {
  period_start: string;
  period_end: string;
  report_type: string;
  report_type_label: string;
  report_period: string;
  generated_at: string;
  author: string;
  // 任务统计
  completed_tasks: TaskSummary[];
  in_progress_tasks: TaskSummary[];
  new_tasks: TaskSummary[];
  overdue_tasks: TaskSummary[];
  next_plan_tasks: TaskSummary[];
  task_total: number;
  task_completed: number;
  completion_rate: number;
  // 专注统计
  focus_total_minutes: number;
  focus_session_count: number;
  focus_avg_minutes: number;
  // 能量统计
  energy_avg: number;
  energy_max_day?: string | null;
  energy_min_day?: string | null;
  // 项目 / 收款
  project?: ProjectSummary | null;
  /**
   * v2.5.2：项目集。
   * - 全局模式：所有 active 项目 + 完成率（用于 `{{项目集}}` 占位符）
   * - 项目模式：单个项目包装成 1 元素 Vec
   */
  projects: ProjectSummary[];
  contract_amount: number;
  received_amount: number;
  pending_amount: number;
  received_rate: number;
  /**
   * v2.5.5 (T-1038)：收件箱（`project_id = NULL`）专注总分钟数
   *
   * - 全局模式：周期内所有收件箱专注
   * - 单项目模式：周期内所有收件箱专注（与全局模式相同）
   */
  inbox_focus_minutes?: number;
  /**
   * v2.5.5 (T-1038)：收件箱专注占比 0.0-100.0
   *
   * - 全局模式：inbox / (Σ project + inbox) × 100
   * - 单项目模式：inbox / (project + inbox) × 100
   * - 总专注为 0 时为 0
   */
  inbox_focus_share?: number;
}

/** 时间范围选项（PeriodRangePicker 内部使用） */
export interface PeriodRangeOption {
  /** 显示文本 */
  label: string;
  /** 周期键（周=W28 / 月=2026-07 / 年=2026） */
  key: string;
  /** 周期起始（YYYY-MM-DD） */
  start: string;
  /** 周期结束（YYYY-MM-DD） */
  end: string;
}

/** AI 自动生成输入（useAutoGenerateReport 用 — 模板生成） */
export interface ReportAutoInput {
  /** 周期聚合输入 */
  input: ReportAggregateInput;
  /** 模板正文（带 {{占位符}}） */
  template: string;
  /** 报告状态（默认 draft） */
  status?: string | null;
}

/**
 * v2.5.6 / T-1039：AI 真生成输入（useAiGenerateReport 用 — LLM 真生成）
 *
 * 与 ReportAutoInput 的本质区别：
 * - `ReportAutoInput` → 后端只做模板占位符替换（不调 LLM）
 * - `ReportAiInput` → 后端会真的调 OpenAI 兼容 LLM 生成报告内容
 *
 * `user_prompt` 来自「模板管理 → AI 提示词」Tab（localStorage 持久化）。
 * 后端会先把 user_prompt 里的 `{{占位符}}` 用真实数据填好，再调 LLM。
 */
export interface ReportAiInput {
  /** 关联项目 ID（None 表示全局） */
  project_id?: string | null;
  /** 报告类型（weekly / monthly / yearly / adhoc） */
  report_type: ReportType | string;
  /** 周期起始（YYYY-MM-DD） */
  period_start: string;
  /** 周期结束（YYYY-MM-DD） */
  period_end: string;
  /** 用户自定义 AI 提示词（来自「模板管理 → AI 提示词」Tab） */
  user_prompt: string;
  /** 报告状态（默认 draft） */
  status?: string | null;
}

/**
 * v2.5.6 / T-1039：AI 真生成的高层包装参数
 *
 * 把 `ReportAiInput` 跟 user_prompt 解耦：
 * - 前端 useAiGenerateReport 只接收「周期 + 类型 + user_prompt」
 * - user_prompt 由调用方从 localStorage 加载，避免 hook 内部再嵌套读取副作用
 */
export interface AiGenerateParams {
  /** 周期聚合输入（project_id / report_type / period_start / period_end） */
  input: ReportAggregateInput;
  /** 用户自定义 AI 提示词（已从 localStorage 加载） */
  user_prompt: string;
  /** 报告状态（默认 draft） */
  status?: string | null;
}
