/**
 * 任务状态排序与分组工具（T-1072，v2.6.21）
 *
 * 用途：
 * - 看板 Tab（KanbanView）：固定显示 5 个标准状态列（进行中/短期/长期/已完成/已取消），
 *   自定义状态排在最后，溢出时横向滚动
 * - 项目 Tab（ProjectView）：在每个项目下按"标准 5 状态 + 自定义状态"分组，
 *   每组左侧显示状态图标（emoji）
 *
 * 5 个标准状态（按用户要求的顺序）：
 *   1. 进行中 (doing)        ⏳  马卡龙粉蓝
 *   2. 短期   (short_term)   📋  马卡龙浅紫
 *   3. 长期   (long_term)    🤔  马卡龙浅粉
 *   4. 已完成 (done)         ✅  马卡龙薄荷
 *   5. 已取消 (cancelled)    🚫  马卡龙桃
 */
import type { TaskStatus, TaskStatusKind } from "@/types/taskStatus";

/** 5 个标准状态的 value 顺序（项目 Tab / 看板 Tab 共用） */
export const STANDARD_STATUS_VALUES: readonly string[] = [
  "doing",
  "short_term",
  "long_term",
  "done",
  "cancelled",
] as const;

/** TaskStatus 的"轻量版"（lib 之间传递，避免循环依赖） */
export type TaskStatusLite = Pick<
  TaskStatus,
  "id" | "value" | "label" | "icon" | "color" | "kind" | "sort_order" | "is_system" | "created_at"
>;

/** 标准状态 value → TaskStatus 缺失时的兜底展示（T-1073 v2.6.22：淡淡浅色系） */
export const STANDARD_STATUS_FALLBACK: Record<
  string,
  { value: string; label: string; icon: string; color: string; kind: TaskStatusKind; sort_order: number }
> = {
  doing: { value: "doing", label: "进行中", icon: "⏳", color: "#D6EAF8", kind: "active", sort_order: 0 },
  short_term: { value: "short_term", label: "短期", icon: "📋", color: "#EBE0F2", kind: "active", sort_order: 1 },
  long_term: { value: "long_term", label: "长期", icon: "🤔", color: "#FCE4EC", kind: "active", sort_order: 2 },
  done: { value: "done", label: "已完成", icon: "✅", color: "#D6F0E5", kind: "completed", sort_order: 3 },
  cancelled: { value: "cancelled", label: "已取消", icon: "🚫", color: "#FCE5D2", kind: "cancelled", sort_order: 4 },
};

/**
 * 解析"标准 5 状态"按 STANDARD_STATUS_VALUES 顺序；剩余的自定义状态按 sort_order 升序追加。
 * 用于看板 / 项目 Tab 的"标准 5 状态必须显示 + 自定义状态追加"场景。
 */
export function buildStandardThenCustomOrder(statuses: TaskStatus[]): TaskStatus[] {
  const byValue = new Map<string, TaskStatus>();
  for (const s of statuses) byValue.set(s.value, s);

  const out: TaskStatus[] = [];
  // 1. 标准 5 状态（按 STANDARD_STATUS_VALUES 顺序，缺失也用 fallback 占位）
  for (const v of STANDARD_STATUS_VALUES) {
    if (byValue.has(v)) {
      out.push(byValue.get(v)!);
    } else {
      // 标准状态缺失 → 用 fallback 兜底（确保 5 列永远存在）
      const fb = STANDARD_STATUS_FALLBACK[v];
      if (fb) {
        out.push({
          id: `fallback_${v}`,
          value: fb.value,
          label: fb.label,
          icon: fb.icon,
          color: fb.color,
          kind: fb.kind,
          sort_order: fb.sort_order,
          is_system: true,
          created_at: "2026-07-15T00:00:00Z",
        });
      }
    }
  }
  // 2. 自定义状态（非标准 5 个）按 sort_order 升序追加
  const customs = statuses
    .filter((s) => !STANDARD_STATUS_VALUES.includes(s.value))
    .sort((a, b) => a.sort_order - b.sort_order);
  out.push(...customs);
  return out;
}

/**
 * 取某个 status value 对应的展示信息（label/icon/color/kind）
 * - 优先用 statusMap
 * - 缺失时用 STANDARD_STATUS_FALLBACK
 * - 都没有时用 "未知" + 中性灰
 */
export function resolveStatus(
  value: string,
  statusMap: Map<string, TaskStatus> | null | undefined,
): { value: string; label: string; icon: string; color: string; kind: TaskStatusKind | "unknown"; isSystem: boolean } {
  const s = statusMap?.get(value);
  if (s) {
    return {
      value: s.value,
      label: s.label,
      icon: s.icon ?? "",
      color: s.color,
      kind: s.kind,
      isSystem: s.is_system,
    };
  }
  const fb = STANDARD_STATUS_FALLBACK[value];
  if (fb) {
    return { value: fb.value, label: fb.label, icon: fb.icon, color: fb.color, kind: fb.kind, isSystem: true };
  }
  return { value, label: value || "未知", icon: "•", color: "#94A3B8", kind: "unknown", isSystem: false };
}
