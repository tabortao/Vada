/**
 * 任务按 年-周-项目-状态 层级分组（v2.1.0 项目 Tab 用，v2.6.21 T-1072 增强状态分组）
 *
 * 数据结构：Year → Week → Project → StatusGroup → Task[]
 * - 年份降序排列（今年在最上面）
 * - 同年内周数降序排列（最近的周在最上面）
 * - 同周内项目按任务数降序 + 项目名升序
 * - 锚定日期 = completed_at ?? due_date ?? started_at ?? created_at
 *   - v2.23.0：优先使用 completed_at（用户原话"以任务最终完成时间来确定它属于哪一周分类"）
 *   - 已完成任务按完成时间归入对应周（回顾项目进展更直观）
 *   - 未完成任务回退到 due_date → started_at → created_at（与 getTaskAnchorDate 一致）
 * - 收件箱任务归入「project_id = null」的特殊"项目"组（id = "_inbox"）
 * - 无锚定日期的任务归入年份 1970（兜底）——v2.6.21 起改为归入"无日期"组并置于所有年份之上
 *   （解决新建任务因无 due_date 而落到 1970 看不见的 bug，T-1072）
 * - 状态分组（v2.6.21 T-1072 新增）：5 标准状态（进行中/短期/长期/已完成/已取消）按固定顺序，
 *   自定义状态追加在末尾，每组含 emoji 图标
 */
import type { Task } from "@/types/task";
import { getTaskAnchorDate } from "@/lib/filter";
import { buildStandardThenCustomOrder, resolveStatus } from "@/lib/taskStatusOrder";
import type { TaskStatus } from "@/types/taskStatus";

/** 状态分组单元（v2.6.21 T-1072 新增） */
export interface StatusGroup {
  /** 状态 value（doing / short_term / done / cancelled / 自定义 value） */
  statusValue: string;
  /** 状态中文名（label） */
  statusLabel: string;
  /** 状态 emoji 图标（缺失时为空字符串） */
  statusIcon: string;
  /** 状态色（hex） */
  statusColor: string;
  /** 该状态下任务 */
  tasks: Task[];
}

/** 周分组单元 */
export interface WeekGroup {
  /** ISO 周数 1-53（无日期组 = 0） */
  week: number;
  /** 中文显示标签：例如「第 27 周 (06-29 ~ 07-05)」 / "无日期" */
  label: string;
  /** 周一（YYYY-MM-DD，UTC）；无日期组为 null */
  monday: string | null;
  /** 周日（YYYY-MM-DD，UTC）；无日期组为 null */
  sunday: string | null;
  /** 该周项目分组 */
  projects: ProjectGroup[];
}

/** 项目分组单元（收件箱用 id = "_inbox"） */
export interface ProjectGroup {
  /** 项目 id；收件箱 = "_inbox" */
  projectId: string;
  /** 项目名（收件箱 = "收件箱"） */
  projectName: string;
  /** 该项目下任务（v2.6.21：当传入 statusMap 时为空数组，任务在 statusGroups 里） */
  tasks: Task[];
  /**
   * v2.6.21 T-1072：状态分组（5 标准 + 自定义）
   * - 当 statusMap 缺失时：为空数组
   * - 当 statusMap 存在时：按"标准 5 状态 + 自定义状态"顺序填入，仅含实际有任务的分组
   *   （空的状态分组会被过滤掉，保持 UI 简洁）
   */
  statusGroups: StatusGroup[];
}

/** 年分组单元 */
export interface YearGroup {
  /** 年份（数字）；无日期组为 null（置于所有年份之上） */
  year: number | null;
  /** 该年内周分组 */
  weeks: WeekGroup[];
}

/** 整树 */
export type WeekProjectTree = YearGroup[];

/** 锚定日期 → { year, week, monday, sunday }（ISO 周） */
function anchorToYearWeek(iso: string | null | undefined): {
  year: number;
  week: number;
  monday: string;
  sunday: string;
} | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  // 计算该日期所在 ISO 周（周一为第一天）
  // 拷贝到 UTC 避免本地时区影响
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7; // 1=Mon, 7=Sun
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  // ISO 周数
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const isoYear = utc.getUTCFullYear();
  // 计算该 ISO 周的周一和周日（用 week=1 起点反推）
  // ISO 周一 = 1月4日所在周的周一
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4DayNum = jan4.getUTCDay() || 7;
  const week1Monday = new Date(jan4);
  week1Monday.setUTCDate(jan4.getUTCDate() - (jan4DayNum - 1));
  const monday = new Date(week1Monday);
  monday.setUTCDate(week1Monday.getUTCDate() + (week - 1) * 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    year: isoYear,
    week,
    monday: formatDate(monday),
    sunday: formatDate(sunday),
  };
}

/** YYYY-MM-DD 格式（UTC） */
function formatDate(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/**
 * 把项目的任务按状态分组（v2.6.21 T-1072 新增）
 * - 按"标准 5 状态 + 自定义状态"顺序
 * - 过滤掉空分组（无任务的分组不显示，保持 UI 简洁）
 */
function buildStatusGroups(
  tasks: Task[],
  orderedStatuses: TaskStatus[],
  statusMap: Map<string, TaskStatus>,
): StatusGroup[] {
  // 按 status value 桶
  const buckets = new Map<string, Task[]>();
  for (const t of tasks) {
    const v = t.status || "_unknown";
    if (!buckets.has(v)) buckets.set(v, []);
    buckets.get(v)!.push(t);
  }
  const groups: StatusGroup[] = [];
  for (const s of orderedStatuses) {
    const list = buckets.get(s.value);
    if (!list || list.length === 0) continue; // 过滤空分组
    groups.push({
      statusValue: s.value,
      statusLabel: s.label,
      statusIcon: s.icon ?? "",
      statusColor: s.color,
      tasks: list,
    });
  }
  // 兜底：脏数据（status value 不在字典里）→ 归入"未分类"组
  const knownValues = new Set(orderedStatuses.map((s) => s.value));
  for (const [v, list] of buckets) {
    if (knownValues.has(v)) continue;
    if (list.length === 0) continue;
    const disp = resolveStatus(v, statusMap);
    groups.push({
      statusValue: v,
      statusLabel: disp.label,
      statusIcon: disp.icon,
      statusColor: disp.color,
      tasks: list,
    });
  }
  return groups;
}

/**
 * 主函数：把任务列表转换为 年-周-项目-状态 树
 *
 * @param tasks 任务列表
 * @param projectNameMap 项目 id → 项目名；缺失任务用空字符串兜底
 * @param statusMap v2.6.21 T-1072：状态字典。传入时启用"项目内按状态分组"，
 *                  不传则保持旧行为（任务直接挂在 project.tasks 下）
 */
export function groupTasksByWeekProject(
  tasks: Task[],
  projectNameMap: Map<string | null, string> = new Map(),
  statusMap?: Map<string, TaskStatus> | null,
): WeekProjectTree {
  // 第 1 层：按 (year, week) 分组；无日期 → 归入 _noDate 桶
  const weekMap = new Map<string, {
    year: number | null;
    week: number;
    monday: string | null;
    sunday: string | null;
    tasks: Task[];
  }>();
  const noDateTasks: Task[] = [];

  for (const t of tasks) {
    // v2.23.0：优先使用 completed_at（已完成任务按完成时间归入对应周）
    // 未完成任务回退到 getTaskAnchorDate（due_date → started_at → created_at）
    const anchor = t.completed_at ?? getTaskAnchorDate(t);
    const yw = anchorToYearWeek(anchor);
    if (!yw) {
      noDateTasks.push(t);
      continue;
    }
    const key = `${yw.year}-${yw.week}`;
    if (!weekMap.has(key)) {
      weekMap.set(key, {
        year: yw.year,
        week: yw.week,
        monday: yw.monday,
        sunday: yw.sunday,
        tasks: [],
      });
    }
    weekMap.get(key)!.tasks.push(t);
  }

  // 转 YearGroup[]，年降序（无日期组在最上）
  const years: YearGroup[] = [];

  // "无日期" 桶（v2.6.21 T-1072 新增）—— 解决新建任务无 due_date 落到 1970 看不见
  if (noDateTasks.length > 0) {
    const projMap = new Map<string, Task[]>();
    for (const t of noDateTasks) {
      const pid = t.project_id ?? "_inbox";
      if (!projMap.has(pid)) projMap.set(pid, []);
      projMap.get(pid)!.push(t);
    }
    const projects = buildProjects(projMap, projectNameMap, statusMap);
    years.push({
      year: null,
      weeks: [
        {
          week: 0,
          label: "无日期",
          monday: null,
          sunday: null,
          projects,
        },
      ],
    });
  }

  // 年降序：直接按 year + week 排序
  const sortedYearWeek = Array.from(weekMap.values()).sort((a, b) => {
    if (a.year === null && b.year === null) return b.week - a.week;
    if (a.year === null) return -1;
    if (b.year === null) return 1;
    if (a.year !== b.year) return b.year - a.year;
    return b.week - a.week;
  });

  for (const wk of sortedYearWeek) {
    // 第 2 层：按 project_id 分组
    const projMap = new Map<string, Task[]>();
    for (const t of wk.tasks) {
      const pid = t.project_id ?? "_inbox";
      if (!projMap.has(pid)) projMap.set(pid, []);
      projMap.get(pid)!.push(t);
    }
    const projects = buildProjects(projMap, projectNameMap, statusMap);
    years.push({
      year: wk.year,
      weeks: [
        {
          week: wk.week,
          // 中文标签：第 N 周 (MM-DD ~ MM-DD)
          label: wk.monday
            ? `第 ${wk.week} 周 (${monthDay(wk.monday)} ~ ${monthDay(wk.sunday!)})`
            : `第 ${wk.week} 周`,
          monday: wk.monday,
          sunday: wk.sunday,
          projects,
        },
      ],
    });
  }

  // 合并同一年内的多个周
  const yearMap = new Map<number | "noDate", YearGroup>();
  for (const y of years) {
    const k = y.year === null ? "noDate" : y.year;
    if (!yearMap.has(k)) {
      yearMap.set(k, { year: y.year, weeks: [] });
    }
    yearMap.get(k)!.weeks.push(...y.weeks);
  }
  // 排序：noDate 在最前，然后年降序
  return Array.from(yearMap.values()).sort((a, b) => {
    if (a.year === null) return -1;
    if (b.year === null) return 1;
    return b.year - a.year;
  });
}

/** 内部：构造 ProjectGroup 列表（带可选状态分组） */
function buildProjects(
  projMap: Map<string, Task[]>,
  projectNameMap: Map<string | null, string>,
  statusMap?: Map<string, TaskStatus> | null,
): ProjectGroup[] {
  const ordered = statusMap
    ? buildStandardThenCustomOrder(Array.from(statusMap.values()))
    : [];
  return Array.from(projMap.entries())
    .map(([pid, list]) => {
      const name = pid === "_inbox"
        ? "收件箱"
        : (projectNameMap.get(pid) ?? projectNameMap.get(null) ?? "已删除项目");
      const statusGroups = statusMap
        ? buildStatusGroups(list, ordered, statusMap)
        : [];
      return {
        projectId: pid,
        projectName: name,
        tasks: statusMap ? [] : list, // v2.6.21：启用状态分组时 tasks 留空（任务在 statusGroups）
        statusGroups,
      };
    })
    .sort((a, b) => {
      // 排序：项目按"状态分组总数"降序 + 项目名升序
      const aCount = a.statusGroups.length > 0
        ? a.statusGroups.reduce((s, g) => s + g.tasks.length, 0)
        : a.tasks.length;
      const bCount = b.statusGroups.length > 0
        ? b.statusGroups.reduce((s, g) => s + g.tasks.length, 0)
        : b.tasks.length;
      if (aCount !== bCount) return bCount - aCount;
      return a.projectName.localeCompare(b.projectName);
    });
}

/** YYYY-MM-DD → MM-DD（用于周标签） */
function monthDay(iso: string): string {
  return iso.slice(5); // "2026-07-05" → "07-05"
}

/** 工具：从 Project[] 构造 projectNameMap（id → name） */
export function projectNameMapFromList(
  projects: { id: string; name: string }[]
): Map<string | null, string> {
  const m = new Map<string | null, string>();
  for (const p of projects) m.set(p.id, p.name);
  return m;
}
