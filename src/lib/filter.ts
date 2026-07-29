/**
 * 任务筛选函数
 * 纯函数，按视图键（today/week/inbox/all/doing）筛选
 *
 * 视图归属规则（v1.7.0 梳理）：
 * - all：全部任务
 * - inbox：t.inbox === true（默认创建后无 project 的任务进入收件箱）
 * - today：截止日期是今天 / 截止日期已过（逾期未完成）/ 无截止日期但创建日期或开始日期是今天
 * - week：截止日期在本周 / 截止日期已过（逾期未完成）/ 无截止日期但创建日期或开始日期在本周
 * - doing：status === "doing"（用户主动切换 / 看板拖拽）
 *
 * 关键：无 due_date 的任务不再被 today/week 视图排除，会按 started_at → created_at 兜底
 * 归入对应日期，确保用户新建的任务能立即出现在「今天 / 本周」视图中。
 */
import type { Task } from "@/types/task";
import { isOverdue, isToday } from "@/lib/format";
import type { TaskViewKey } from "@/stores/feature";

/** 判断日期是否在本周（周一到周日） */
export function isThisWeek(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return false;
  const now = new Date();
  // 当前是周几（0=Sun, 1=Mon, ... 6=Sat）
  const dow = now.getDay();
  // 周一为本周第一天
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 7);
  return d.getTime() >= monday.getTime() && d.getTime() < sunday.getTime();
}

/** 判断日期是否在今天或更早（且未完成）— 用于"逾期"判定 */
export function isOverdueOpen(t: Task): boolean {
  if (t.status === "done" || t.status === "cancelled") return false;
  return isOverdue(t.due_date);
}

/**
 * 获取任务的锚定日期（用于 today/week 视图分类）
 *
 * 优先级：due_date → started_at → created_at
 * - 有截止日期：用截止日期（用户明确设定的 deadline 优先级最高）
 * - 无截止日期但有开始日期：用开始日期（用户主动设定的开始时间）
 * - 都没有：用创建日期（任务诞生的时间，作为兜底锚点）
 */
export function getTaskAnchorDate(t: Task): string | null {
  return t.due_date ?? t.started_at ?? t.created_at;
}

/** 按视图键筛选任务 */
export function filterByView(tasks: Task[], view: TaskViewKey): Task[] {
  switch (view) {
    case "all":
      return tasks;
    case "inbox":
      // v2.26.7：收件箱仅显示未完成（active）任务，与后端 count_by_view 对齐
      return tasks.filter((t) => t.inbox && t.status !== "done" && t.status !== "cancelled");
    case "today":
      // 截止日期是今天 / 逾期未完成 / 无截止日期但锚定日期是今天
      return tasks.filter((t) => {
        const anchor = getTaskAnchorDate(t);
        return isToday(anchor) || isOverdueOpen(t);
      });
    case "week":
      // 截止日期在本周 / 逾期未完成 / 无截止日期但锚定日期在本周
      return tasks.filter((t) => {
        const anchor = getTaskAnchorDate(t);
        return isThisWeek(anchor) || isOverdueOpen(t);
      });
    case "doing":
      return tasks.filter((t) => t.status === "doing");
    case "completed":
      // v2.18.0：已完成视图（status='done'）
      // 后端 buildFilter 已传 status='done'，理论上 tasks 全是 done；
      // 这里再过滤一次是防御性写法（兼容 statusMap 自定义完成态）
      return tasks.filter((t) => t.status === "done");
    case "trash":
      // v2.18.0：垃圾桶视图（deleted_at 非空）
      // 后端 buildFilter 已传 deleted=true，前端不再过滤（直接返回所有）
      return tasks;
    default:
      return tasks;
  }
}

/** 通用任务筛选：按状态、优先级、是否逾期、收藏 */
export interface TaskExtraFilter {
  status?: string;
  priority?: number;
  overdueOnly?: boolean;
  favoriteOnly?: boolean;
}

export function filterByExtra(
  tasks: Task[],
  extra: TaskExtraFilter
): Task[] {
  return tasks.filter((t) => {
    if (extra.status && t.status !== extra.status) return false;
    if (extra.priority !== undefined && t.priority !== extra.priority) return false;
    if (extra.overdueOnly && !isOverdueOpen(t)) return false;
    if (extra.favoriteOnly && !t.is_favorite) return false;
    return true;
  });
}

/** 搜索：标题或描述包含关键词（不区分大小写） */
export function searchTasks(tasks: Task[], keyword: string): Task[] {
  if (!keyword) return tasks;
  const k = keyword.toLowerCase();
  return tasks.filter(
    (t) =>
      t.title.toLowerCase().includes(k) ||
      (t.description && t.description.toLowerCase().includes(k))
  );
}
