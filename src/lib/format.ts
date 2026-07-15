// 公共格式化函数

import {
  DEFAULT_PROJECT_TYPES,
  DEFAULT_PROJECT_PHASES,
  getDefaultProjectTypeLabels,
  getDefaultProjectPhaseLabels,
} from "@/stores/taxonomy";

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const now = Date.now();
  const diff = (d.getTime() - now) / 1000; // 秒
  const abs = Math.abs(diff);
  if (abs < 60) return "刚刚";
  if (abs < 3600) return `${Math.floor(abs / 60)} 分钟${diff < 0 ? "前" : "后"}`;
  if (abs < 86400) return `${Math.floor(abs / 3600)} 小时${diff < 0 ? "前" : "后"}`;
  if (abs < 2592000) return `${Math.floor(abs / 86400)} 天${diff < 0 ? "前" : "后"}`;
  return formatDate(iso);
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return `¥${amount.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function isOverdue(due: string | null | undefined): boolean {
  if (!due) return false;
  return new Date(due).getTime() < Date.now();
}

export function isToday(due: string | null | undefined): boolean {
  if (!due) return false;
  const d = new Date(due);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function todayLocalDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 将 Date 转为本地时间的 datetime-local 输入格式 (YYYY-MM-DDTHH:mm) */
export function toLocalDatetimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * v2.3.0：项目类型 / 阶段字典从 `lib/format.ts` 迁移到 `stores/taxonomy.ts`，
 * 改为可在「新建/编辑项目」对话框内由用户增删改。
 *
 * 此处保留导出（指向默认字典）以兼容旧测试和旧代码。
 * 实际渲染时务必使用 `useTaxonomyStore` 的 `useProjectTypeOptions()` /
 * `useProjectPhaseOptions()` 或直接 select `projectTypes` / `projectPhases`。
 */
export const PROJECT_TYPE_LABELS: Record<string, string> = getDefaultProjectTypeLabels();

export const PROJECT_PHASE_LABELS: Record<string, string> = getDefaultProjectPhaseLabels();

// 兼容旧 default 值的直接访问
export const DEFAULT_PROJECT_TYPES_EXPORT = DEFAULT_PROJECT_TYPES;
export const DEFAULT_PROJECT_PHASES_EXPORT = DEFAULT_PROJECT_PHASES;

export const TASK_STATUS_LABELS: Record<string, string> = {
  todo: "待办",
  doing: "进行中",
  done: "已完成",
  cancelled: "已取消",
};

/**
 * v2.6.20 起：状态字典由数据库 task_statuses 动态维护，label/color/icon 都可由用户改。
 * 此处保留的 fallback 仅用于"动态数据未就绪"或"任务引用了已删除状态的脏数据"时的兜底。
 *
 * 推荐在组件里使用 `useTaskStatus(value)` 拿到的 TaskStatus，再走 `getStatusDisplay()` 渲染。
 */
export const TASK_STATUS_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  todo: { bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-700 dark:text-slate-300", dot: "#64748B" },
  doing: { bg: "bg-blue-100 dark:bg-blue-900/40", text: "text-blue-700 dark:text-blue-300", dot: "#2563EB" },
  done: { bg: "bg-emerald-100 dark:bg-emerald-900/40", text: "text-emerald-700 dark:text-emerald-300", dot: "#059669" },
  cancelled: { bg: "bg-red-100 dark:bg-red-900/40", text: "text-red-700 dark:text-red-300", dot: "#DC2626" },
};

/** 状态图标组件（16×16 内联 svg） */
import { Circle, LoaderCircle, CheckCircle2, XCircle } from "lucide-react";
export const TASK_STATUS_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  todo: Circle,
  doing: LoaderCircle,
  done: CheckCircle2,
  cancelled: XCircle,
};

/** v2.6.20 兜底：用于 TaskStatus 不在 fallback 表中时 */
export const FALLBACK_STATUS_ICON = Circle;

/** v2.6.20 兜底：取状态显示图标（fallback 表里没有就用 FALLBACK_STATUS_ICON） */
export function getFallbackStatusIcon(value: string): React.ComponentType<{ className?: string }> {
  return TASK_STATUS_ICONS[value] ?? FALLBACK_STATUS_ICON;
}

export const PRIORITY_LABELS: Record<number, string> = {
  0: "P0 紧急",
  1: "P1 高",
  2: "P2 中",
  3: "P3 低",
};

export const PRIORITY_COLORS: Record<number, string> = {
  0: "#F87171",
  1: "#F59E0B",
  2: "#5B5BD6",
  3: "#6B7280",
};
