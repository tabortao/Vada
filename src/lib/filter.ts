/**
 * 任务筛选函数
 * 纯函数，按视图键（today/week/inbox/all/doing）筛选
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

/** 按视图键筛选任务 */
export function filterByView(tasks: Task[], view: TaskViewKey): Task[] {
  switch (view) {
    case "all":
      return tasks;
    case "inbox":
      return tasks.filter((t) => t.inbox);
    case "today":
      return tasks.filter((t) => isToday(t.due_date) || isOverdueOpen(t));
    case "week":
      return tasks.filter((t) => isThisWeek(t.due_date) || isOverdueOpen(t));
    case "doing":
      return tasks.filter((t) => t.status === "doing");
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
