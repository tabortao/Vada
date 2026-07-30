/**
 * 任务排序函数
 * 纯函数，不修改入参；稳定排序；未设截止日期的任务排在最后
 */
import type { Task } from "@/types/task";

/** 排序方向 */
export type SortOrder = "asc" | "desc";

/**
 * 按截止日期升序排序
 * - 截止日期为 null 的任务排在最后
 * - 同截止日期的保持原相对顺序（稳定排序）
 *
 * @param tasks 待排序的任务列表
 * @param order 排序方向，默认 'asc'
 * @returns 新数组（不修改入参）
 */
export function sortByDueDate(tasks: Task[], order: SortOrder = "asc"): Task[] {
  const result = [...tasks];
  const dir = order === "asc" ? 1 : -1;
  return result.sort((a, b) => {
    // null 排到末尾
    if (a.due_date == null && b.due_date == null) return 0;
    if (a.due_date == null) return 1;
    if (b.due_date == null) return -1;
    const cmp = a.due_date.localeCompare(b.due_date);
    return cmp * dir;
  });
}

/**
 * 按优先级升序排序（P0 最高在前）
 * - 数值越小优先级越高
 * - 相同优先级保持原相对顺序
 */
export function sortByPriority(tasks: Task[], order: SortOrder = "asc"): Task[] {
  const result = [...tasks];
  const dir = order === "asc" ? 1 : -1;
  return result.sort((a, b) => {
    const cmp = a.priority - b.priority;
    return cmp * dir;
  });
}

/**
 * 按创建时间倒序（最新在前）
 * - 字符串比较（ISO-8601 可比）
 */
export function sortByCreatedAt(tasks: Task[], order: SortOrder = "desc"): Task[] {
  const result = [...tasks];
  const dir = order === "asc" ? 1 : -1;
  return result.sort((a, b) => {
    return a.created_at.localeCompare(b.created_at) * dir;
  });
}

/**
 * v2.20.0：按手动排序值升序（学习滴答清单，默认排序）
 *
 * - `sort_order` 越小越靠前（用户拖拽后的顺序）
 * - `sort_order` 缺失（旧数据）视为 0
 * - 同 `sort_order` 保持原相对顺序（稳定排序）
 * - `order` 参数仅用于 UI 一致性，manual 模式下通常用 asc
 */
export function sortByManual(tasks: Task[], order: SortOrder = "asc"): Task[] {
  const result = [...tasks];
  const dir = order === "asc" ? 1 : -1;
  return result.sort((a, b) => {
    const sa = a.sort_order ?? 0;
    const sb = b.sort_order ?? 0;
    return (sa - sb) * dir;
  });
}

/** 任务排序键枚举（v2.20.0：新增 manual 为默认） */
export type SortKey = "manual" | "due_date" | "priority" | "created_at";

/**
 * v2.27.1 T-3099：单条任务两元素比较器（先 is_favorite 后 sortKey）
 *
 * 设计要点：
 * - **组合 comparator**（非"先分区再排序"两阶段）——两阶段方案会被 sortBy* 内部
 *   comparator 返回非 0 时覆盖 is_favorite 分区（如 sort_order=0 的非置顶任务
 *   会被排到置顶任务之前）。必须在同一 comparator 内先比 is_favorite 再比 sortKey。
 * - is_favorite 降序：true 排在 false 之前（置顶任务始终最前）
 * - 同 is_favorite 等级内按 sortKey 比较（manual/due_date/priority/created_at）
 * - due_date 为 null 排末尾（与 sortByDueDate 行为一致）
 * - 返回 0 时由 Array.prototype.sort 稳定性保持原相对顺序（ES2019+ 保证）
 */
function compareTasks(
  a: Task,
  b: Task,
  key: SortKey,
  dir: 1 | -1,
): number {
  // 1. 置顶优先（is_favorite 降序）
  if (a.is_favorite !== b.is_favorite) {
    return a.is_favorite ? -1 : 1;
  }
  // 2. 同 is_favorite 等级内按 sortKey 排序
  switch (key) {
    case "manual": {
      const sa = a.sort_order ?? 0;
      const sb = b.sort_order ?? 0;
      return (sa - sb) * dir;
    }
    case "due_date": {
      if (a.due_date == null && b.due_date == null) return 0;
      if (a.due_date == null) return 1;
      if (b.due_date == null) return -1;
      return a.due_date.localeCompare(b.due_date) * dir;
    }
    case "priority":
      return (a.priority - b.priority) * dir;
    case "created_at":
      return a.created_at.localeCompare(b.created_at) * dir;
    default:
      return 0;
  }
}

/**
 * 通用排序入口
 *
 * v2.27.1 T-3101：先按 is_favorite 降序（置顶任务排前），再按 sortKey 排序。
 * 修复"右键置顶后 UI 列表顺序不变"问题——原实现完全忽略 is_favorite 字段，
 * 导致即使数据库写入成功，前端 sortTasks 也不会把置顶任务移到顶部。
 *
 * 分组语义：groupByTasks 在 sortTasks 之后执行，因此每个分组内
 * 置顶任务仍排在该组最前（不跨组置顶），符合"组内置顶"语义。
 *
 * @param tasks 待排序任务
 * @param key 排序键
 * @param order 排序方向
 */
export function sortTasks(
  tasks: Task[],
  key: SortKey,
  order: SortOrder = "asc"
): Task[] {
  const dir = order === "asc" ? 1 : -1;
  return [...tasks].sort((a, b) => compareTasks(a, b, key, dir));
}
