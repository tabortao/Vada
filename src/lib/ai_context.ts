/**
 * AI 上下文构建器
 *
 * 把当前项目 / 任务数据序列化成 AI 可读的 system prompt 片段，
 * 让 AI 在对话时能基于真实数据回答（例如"我在做什么项目"、"有哪些逾期任务"）。
 */
import type { Project } from "@/types/project";
import type { Task } from "@/types/task";

interface ContextInput {
  projects: Project[];
  tasks: Task[];
  /** 最多包含任务数（默认 30） */
  maxTasks?: number;
}

const DEFAULT_MAX_TASKS = 30;

/**
 * 构建 AI 系统提示中的「数据上下文」段落
 *
 * - 包含所有 active 项目
 * - 包含最近的任务（默认 30 条，按 updated_at 倒序）
 * - 包含统计数据
 */
export function buildAiContext({ projects, tasks, maxTasks = DEFAULT_MAX_TASKS }: ContextInput): string {
  const lines: string[] = [];
  lines.push("## 当前数据快照");
  lines.push("");

  // 项目
  const activeProjects = projects.filter((p) => p.status === "active");
  lines.push(`### 项目（共 ${activeProjects.length} 个进行中）`);
  if (activeProjects.length === 0) {
    lines.push("（暂无进行中的项目）");
  } else {
    for (const p of activeProjects.slice(0, 20)) {
      lines.push(
        `- [${p.id.slice(0, 8)}] ${p.name}（类型：${p.type}，阶段：${p.phase}` +
          (p.client ? `，客户：${p.client}` : "") +
          (p.end_date ? `，预计 ${p.end_date} 完成` : "") +
          "）",
      );
    }
    if (activeProjects.length > 20) {
      lines.push(`... 另有 ${activeProjects.length - 20} 个项目省略`);
    }
  }
  lines.push("");

  // 任务统计
  const stats = computeTaskStats(tasks);
  lines.push("### 任务统计");
  lines.push(`- 总数：${stats.total}`);
  lines.push(`- 待办：${stats.todo}  进行中：${stats.doing}  已完成：${stats.done}  已取消：${stats.cancelled}`);
  if (stats.overdue > 0) {
    lines.push(`- **逾期：${stats.overdue}**`);
  }
  if (stats.today_due > 0) {
    lines.push(`- 今日截止：${stats.today_due}`);
  }
  if (stats.week_due > 0) {
    lines.push(`- 本周截止：${stats.week_due}`);
  }
  lines.push("");

  // 任务列表（按 updated_at 倒序）
  const sorted = [...tasks].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const limited = sorted.slice(0, maxTasks);
  lines.push(`### 任务列表（最近 ${limited.length} 条）`);
  if (limited.length === 0) {
    lines.push("（暂无任务）");
  } else {
    for (const t of limited) {
      const project = t.project_id ? projects.find((p) => p.id === t.project_id) : null;
      const projLabel = project ? `《${project.name}》` : "【收件箱】";
      const dueLabel = t.due_date ? ` 截止 ${t.due_date}` : "";
      const doneLabel = t.status === "done" ? " [已完成]" : "";
      const overdueLabel =
        t.status !== "done" &&
        t.due_date &&
        new Date(t.due_date).getTime() < Date.now() - 24 * 3600 * 1000
          ? " [逾期]"
          : "";
      const descLabel = t.description ? ` — ${truncate(t.description, 60)}` : "";
      lines.push(
        `- [${t.id.slice(0, 8)}] ${t.title}${descLabel} (${projLabel}${dueLabel}${doneLabel}${overdueLabel})`,
      );
    }
  }

  return lines.join("\n");
}

function computeTaskStats(tasks: Task[]) {
  const now = Date.now();
  const day = 24 * 3600 * 1000;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = todayStart.getTime() + day;
  const weekEnd = todayStart.getTime() + 7 * day;

  let todo = 0;
  let doing = 0;
  let done = 0;
  let cancelled = 0;
  let overdue = 0;
  let today_due = 0;
  let week_due = 0;
  for (const t of tasks) {
    if (t.status === "todo") todo++;
    else if (t.status === "doing") doing++;
    else if (t.status === "done") done++;
    else if (t.status === "cancelled") cancelled++;
    if (t.status !== "done" && t.status !== "cancelled" && t.due_date) {
      const due = new Date(t.due_date).getTime();
      if (due < now - day) overdue++;
      if (due >= todayStart.getTime() && due < todayEnd) today_due++;
      else if (due >= todayStart.getTime() && due < weekEnd) week_due++;
    }
  }
  return { total: tasks.length, todo, doing, done, cancelled, overdue, today_due, week_due };
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "…";
}
