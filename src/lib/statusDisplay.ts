/**
 * 任务状态展示辅助函数（T-1071，v2.6.20）
 *
 * 提供：
 * - `StatusDisplay` 统一展示接口：{ label, color, dot, icon, kind, isSystem }
 * - `resolveStatusDisplay(value, map)`：根据 value 查 TaskStatusMap，返回 StatusDisplay
 *   - 命中 → 用数据库动态值（用户改的 label / color / icon）
 *   - 未命中 → 用 fallback 表（lib/format.ts）保证老数据 / 未加载状态下能渲染
 *
 * 设计动机：
 * - 旧代码依赖 `TASK_STATUS_LABELS[value]` / `TASK_STATUS_COLORS[value]` 字典查找，
 *   无法响应用户改的状态。新接口统一以"查 map → fallback"的方式拿数据。
 * - 业务组件只需 `resolveStatusDisplay(task.status, statusMap)` 即可拿到展示所需的所有字段。
 */
import {
  TASK_STATUS_COLORS,
  TASK_STATUS_ICONS,
  TASK_STATUS_LABELS,
  FALLBACK_STATUS_ICON,
} from "@/lib/format";
import type { TaskStatus, TaskStatusKind } from "@/types/taskStatus";
import { Circle } from "lucide-react";

export interface StatusDisplay {
  /** 中文显示名 */
  label: string;
  /** 颜色（hex / rgb / hsl 等 CSS color） */
  color: string;
  /** lucide 组件（用于 UI 渲染） */
  Icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  /** emoji 字符（仅当数据库存的 icon 是 emoji 时；lucide 命名空间时为 null） */
  emoji: string | null;
  /** 类型（active / completed / cancelled） */
  kind: TaskStatusKind | "unknown";
  /** 是否系统内置 */
  isSystem: boolean;
}

/** 是否是 emoji 字符（粗略：非 ASCII / 特定 Unicode 范围） */
function isEmoji(s: string): boolean {
  // 不在 ASCII 范围内且不为空
  if (!s) return false;
  // 简单启发：包含 BMP 之外的字符或 surrogate 范围即为 emoji
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 0x2000) return true;
  }
  return false;
}

/** 从 icon 字符串解析出"可渲染的 React 组件 + emoji" */
function resolveIcon(
  icon: string | null | undefined,
  fallbackKey: string,
): { Icon: React.ComponentType<{ className?: string }>; emoji: string | null } {
  if (!icon) {
    return {
      Icon: TASK_STATUS_ICONS[fallbackKey] ?? FALLBACK_STATUS_ICON,
      emoji: null,
    };
  }
  // lucide:xxx 命名空间
  if (icon.startsWith("lucide:")) {
    const name = icon.slice("lucide:".length);
    // 这里用 Circle 兜底，因为 lucide 图标无法在 lib 层动态 import
    // 实际渲染时由 StatusIconWithLucide 组件按需 resolve
    return { Icon: Circle, emoji: `:${name}:` };
  }
  // emoji 直接返回
  if (isEmoji(icon)) {
    return { Icon: Circle, emoji: icon };
  }
  return {
    Icon: TASK_STATUS_ICONS[fallbackKey] ?? FALLBACK_STATUS_ICON,
    emoji: null,
  };
}

/**
 * 把数据库 TaskStatus 解析为展示所需的 StatusDisplay。
 */
export function toStatusDisplay(s: TaskStatus | null | undefined, fallbackKey: string): StatusDisplay {
  if (!s) {
    // 兜底：fallback 表里有就拿，没有就给空
    return {
      label: TASK_STATUS_LABELS[fallbackKey] ?? fallbackKey,
      color: TASK_STATUS_COLORS[fallbackKey]?.dot ?? "#64748B",
      Icon: TASK_STATUS_ICONS[fallbackKey] ?? FALLBACK_STATUS_ICON,
      emoji: null,
      kind: "unknown",
      isSystem: true,
    };
  }
  const { Icon, emoji } = resolveIcon(s.icon, fallbackKey);
  return {
    label: s.label,
    color: s.color,
    Icon,
    emoji,
    kind: s.kind,
    isSystem: s.is_system,
  };
}

/**
 * 便捷函数：查 map 后 resolve display。
 * 推荐用法：resolveStatusDisplay(task.status, statusMap)。
 */
export function resolveStatusDisplay(
  value: string | null | undefined,
  statusMap: Map<string, TaskStatus> | null | undefined,
  fallbackKey: string = "todo",
): StatusDisplay {
  if (!value) {
    return toStatusDisplay(null, fallbackKey);
  }
  const s = statusMap?.get(value) ?? null;
  // 没找到时用 value 作为 fallback key，便于渲染脏数据
  return toStatusDisplay(s, s ? fallbackKey : value);
}
