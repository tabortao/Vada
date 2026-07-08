// 公共格式化函数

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

export const PROJECT_TYPE_LABELS: Record<string, string> = {
  green: "绿建评价",
  sponge: "海绵城市",
  energy: "节能咨询",
  other: "其他",
};

export const PROJECT_PHASE_LABELS: Record<string, string> = {
  pre_consult: "前期咨询",
  scheme: "方案设计",
  construction: "施工图设计",
  construction_support: "施工配合",
  closing: "收尾交付",
};

export const TASK_STATUS_LABELS: Record<string, string> = {
  todo: "待办",
  doing: "进行中",
  done: "已完成",
  cancelled: "已取消",
};

/** 状态配色：用于 Badge 的背景 + 文字色 */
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
