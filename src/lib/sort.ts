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
 * 通用排序入口
 * @param tasks 待排序任务
 * @param key 排序键
 * @param order 排序方向
 */
export function sortTasks(
  tasks: Task[],
  key: SortKey,
  order: SortOrder = "asc"
): Task[] {
  switch (key) {
    case "manual":
      return sortByManual(tasks, order);
    case "due_date":
      return sortByDueDate(tasks, order);
    case "priority":
      return sortByPriority(tasks, order);
    case "created_at":
      return sortByCreatedAt(tasks, order);
    default:
      return tasks;
  }
}
