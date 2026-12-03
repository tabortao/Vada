/**
 * 任务视图归类 / 分组 / 排序 / 搜索（纯函数，供单测与视图共用）
 *
 * 与桌面端规则保持一致：
 * - 锚定日期 = due_date ?? started_at ?? created_at
 * - 「今天 / 本周」包含逾期未完成任务（避免逾期任务被漏掉）
 */
import {
  parseDate,
  startOfDay,
  isSameDay,
  startOfWeek,
  endOfWeek,
} from "./date.js";

export const PRIORITY_LABELS = { 0: "P0", 1: "P1", 2: "P2", 3: "P3" };

export function statusMeta(statuses, value) {
  const found = (statuses || []).find((s) => s.value === value);
  if (found) return found;
  const fallback = {
    done: { value: "done", label: "已完成", color: "#16a34a", kind: "completed" },
    cancelled: { value: "cancelled", label: "已取消", color: "#9ca3af", kind: "cancelled" },
    doing: { value: "doing", label: "进行中", color: "#5b5bd6", kind: "active" },
    short_term: { value: "short_term", label: "短期", color: "#3b82f6", kind: "active" },
    long_term: { value: "long_term", label: "长期", color: "#8b5cf6", kind: "active" },
  };
  return fallback[value] || { value, label: value, color: "#9ca3af", kind: "active" };
}

function kindOf(task, statuses) {
  return statusMeta(statuses, task.status).kind;
}

export function isCompleted(task, statuses) {
  return kindOf(task, statuses) === "completed";
}

export function isClosed(task, statuses) {
  const kind = kindOf(task, statuses);
  return kind === "completed" || kind === "cancelled";
}

/** 锚定日期：due_date ?? started_at ?? created_at */
export function getAnchorDate(task) {
  return parseDate(task.due_date || task.started_at || task.created_at);
}

export function isOverdueOpen(task, now = new Date(), statuses) {
  if (isClosed(task, statuses)) return false;
  const due = parseDate(task.due_date);
  return !!due && due.getTime() < now.getTime();
}

function inRange(anchor, start, end) {
  return !!anchor && anchor.getTime() >= start.getTime() && anchor.getTime() <= end.getTime();
}

export function inView(task, view, now = new Date(), statuses) {
  if (!task || task.deleted_at) return false;
  const completed = isCompleted(task, statuses);
  switch (view) {
    case "all":
      return true;
    case "inbox":
      return task.inbox === true && !completed;
    case "today": {
      if (completed) return false;
      const anchor = getAnchorDate(task);
      return isOverdueOpen(task, now, statuses) || (!!anchor && isSameDay(anchor, now));
    }
    case "week": {
      if (completed) return false;
      const anchor = getAnchorDate(task);
      return (
        isOverdueOpen(task, now, statuses) ||
        inRange(anchor, startOfWeek(now), endOfWeek(now))
      );
    }
    case "doing":
      return task.status === "doing";
    case "completed":
      return completed;
    default:
      return true;
  }
}

/** 「全部」时间桶：overdue / today / week / later / completed */
export function bucketOf(task, now = new Date(), statuses) {
  if (isCompleted(task, statuses)) return "completed";
  const due = parseDate(task.due_date);
  if (due && due.getTime() < now.getTime() && !isClosed(task, statuses)) return "overdue";
  const anchor = getAnchorDate(task);
  if (anchor && isSameDay(anchor, now)) return "today";
  if (inRange(anchor, startOfWeek(now), endOfWeek(now))) return "week";
  return "later";
}

function timeOf(value) {
  const d = parseDate(value);
  return d ? d.getTime() : Number.POSITIVE_INFINITY;
}

/**
 * 排序：due（默认）/ priority / created
 * - due：截止升序（无截止置底）→ 优先级降序 → 创建时间升序
 * - priority：P0 → P3，再按截止
 * - created：创建时间倒序
 */
export function sortTasks(tasks, key = "due") {
  const rows = [...tasks];
  if (key === "priority") {
    rows.sort(
      (a, b) =>
        (a.priority ?? 2) - (b.priority ?? 2) ||
        timeOf(a.due_date) - timeOf(b.due_date) ||
        timeOf(a.created_at) - timeOf(b.created_at),
    );
    return rows;
  }
  if (key === "created") {
    rows.sort((a, b) => timeOf(b.created_at) - timeOf(a.created_at));
    return rows;
  }
  rows.sort(
    (a, b) =>
      timeOf(a.due_date) - timeOf(b.due_date) ||
      (a.priority ?? 2) - (b.priority ?? 2) ||
      timeOf(a.created_at) - timeOf(b.created_at),
  );
  return rows;
}

/** 分组：none / project / priority / status */
export function groupTasks(tasks, groupKey, ctx = {}) {
  if (!groupKey || groupKey === "none") {
    return [{ key: "none", label: "", tasks: [...tasks] }];
  }
  if (groupKey === "project") {
    const groups = [];
    const inbox = tasks.filter((t) => !t.project_id);
    if (inbox.length) {
      groups.push({ key: "", label: "收件箱", color: "#9ca3af", tasks: inbox });
    }
    (ctx.projects || []).forEach((p) => {
      const rows = tasks.filter((t) => t.project_id === p.id);
      if (rows.length) groups.push({ key: p.id, label: p.name, color: p.color, tasks: rows });
    });
    const known = new Set((ctx.projects || []).map((p) => p.id));
    const others = tasks.filter((t) => t.project_id && !known.has(t.project_id));
    if (others.length) {
      groups.push({ key: "__other", label: "其他项目", color: "#9ca3af", tasks: others });
    }
    return groups;
  }
  if (groupKey === "priority") {
    return [0, 1, 2, 3]
      .map((p) => ({
        key: String(p),
        label: PRIORITY_LABELS[p],
        color: ["#e5484d", "#f76808", "#3b82f6", "#9ca3af"][p],
        tasks: tasks.filter((t) => (t.priority ?? 2) === p),
      }))
      .filter((g) => g.tasks.length);
  }
  // status
  const groups = [];
  (ctx.statuses || []).forEach((s) => {
    const rows = tasks.filter((t) => t.status === s.value);
    if (rows.length) groups.push({ key: s.value, label: s.label, color: s.color, tasks: rows });
  });
  const known = new Set((ctx.statuses || []).map((s) => s.value));
  const others = tasks.filter((t) => !known.has(t.status));
  if (others.length) {
    groups.push({ key: "__other", label: "其他状态", color: "#9ca3af", tasks: others });
  }
  return groups;
}

export function searchTasks(tasks, keyword) {
  const q = String(keyword || "").trim().toLowerCase();
  if (!q) return [];
  return tasks.filter(
    (t) =>
      String(t.title || "").toLowerCase().includes(q) ||
      String(t.description || "").toLowerCase().includes(q),
  );
}

export function countsOf(tasks, now = new Date(), statuses) {
  const out = { today: 0, overdue: 0, doing: 0, inbox: 0, week: 0, completed: 0 };
  tasks.forEach((t) => {
    if (inView(t, "today", now, statuses)) out.today += 1;
    if (isOverdueOpen(t, now, statuses)) out.overdue += 1;
    if (t.status === "doing") out.doing += 1;
    if (inView(t, "inbox", now, statuses)) out.inbox += 1;
    if (inView(t, "week", now, statuses)) out.week += 1;
    if (isCompleted(t, statuses)) out.completed += 1;
  });
  return out;
}

/** 今日完成进度：{ total, done, percent }（已完成按 completed_at 落在今天统计） */
export function todayProgress(tasks, now = new Date(), statuses) {
  const openToday = tasks.filter((t) => inView(t, "today", now, statuses));
  const doneToday = tasks.filter((t) => {
    if (!isCompleted(t, statuses)) return false;
    const at = parseDate(t.completed_at);
    return !!at && isSameDay(at, now);
  });
  const total = openToday.length + doneToday.length;
  return {
    total,
    done: doneToday.length,
    percent: total ? Math.round((doneToday.length / total) * 100) : 0,
  };
}
