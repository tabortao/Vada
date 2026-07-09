/**
 * 任务按 年-周-项目 层级分组（v2.1.0 项目 Tab 用）
 *
 * 数据结构：Year → Week → Project → Task[]
 * - 年份降序排列（今年在最上面）
 * - 同年内周数降序排列（最近的周在最上面）
 * - 同周内项目按任务数降序 + 项目名升序
 * - 锚定日期 = due_date ?? started_at ?? created_at（与 getTaskAnchorDate 一致）
 * - 收件箱任务归入「project_id = null」的特殊"项目"组（id = "_inbox"）
 * - 无锚定日期的任务归入年份 1970 / 周 1 兜底组
 */
import type { Task } from "@/types/task";
import { getTaskAnchorDate } from "@/lib/filter";

/** 周分组单元 */
export interface WeekGroup {
  /** ISO 周数 1-53 */
  week: number;
  /** 中文显示标签：例如「第 27 周 (06-29 ~ 07-05)」 */
  label: string;
  /** 周一（YYYY-MM-DD，UTC） */
  monday: string;
  /** 周日（YYYY-MM-DD，UTC） */
  sunday: string;
  /** 该周项目分组 */
  projects: ProjectGroup[];
}

/** 项目分组单元（收件箱用 id = "_inbox"） */
export interface ProjectGroup {
  /** 项目 id；收件箱 = "_inbox" */
  projectId: string;
  /** 项目名（收件箱 = "收件箱"） */
  projectName: string;
  /** 该项目下任务 */
  tasks: Task[];
}

/** 年分组单元 */
export interface YearGroup {
  /** 年份（数字） */
  year: number;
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
} {
  // 兜底：1970-01-01（用于无锚定日期的任务，应过滤前不调用）
  if (!iso) {
    return { year: 1970, week: 1, monday: "1970-01-01", sunday: "1970-01-04" };
  }
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return { year: 1970, week: 1, monday: "1970-01-01", sunday: "1970-01-04" };
  }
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
 * 主函数：把任务列表转换为 年-周-项目 树
 *
 * @param tasks 任务列表
 * @param projectNameMap 项目 id → 项目名；缺失任务用空字符串兜底
 */
export function groupTasksByWeekProject(
  tasks: Task[],
  projectNameMap: Map<string | null, string> = new Map()
): WeekProjectTree {
  // 第 1 层：按 (year, week) 分组（Map 保序）
  const weekMap = new Map<string, {
    year: number;
    week: number;
    monday: string;
    sunday: string;
    tasks: Task[];
  }>();

  for (const t of tasks) {
    const anchor = getTaskAnchorDate(t);
    const yw = anchorToYearWeek(anchor);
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

  // 转 YearGroup[]，年降序
  const years: YearGroup[] = [];
  // 年降序：直接用 Map 插入序（按首次出现顺序）即可——但更稳妥：先按 year 排序
  const sortedYearWeek = Array.from(weekMap.values()).sort((a, b) => {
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
    // 排序：项目按任务数降序 + 项目名升序
    const projects: ProjectGroup[] = Array.from(projMap.entries())
      .map(([pid, list]) => {
        const name = pid === "_inbox"
          ? "收件箱"
          : (projectNameMap.get(pid) ?? projectNameMap.get(null) ?? "已删除项目");
        return { projectId: pid, projectName: name, tasks: list };
      })
      .sort((a, b) => {
        if (a.tasks.length !== b.tasks.length) return b.tasks.length - a.tasks.length;
        return a.projectName.localeCompare(b.projectName);
      });

    years.push({
      year: wk.year,
      weeks: [
        {
          week: wk.week,
          // 中文标签：第 N 周 (MM-DD ~ MM-DD)
          label: `第 ${wk.week} 周 (${monthDay(wk.monday)} ~ ${monthDay(wk.sunday)})`,
          monday: wk.monday,
          sunday: wk.sunday,
          projects,
        },
      ],
    });
  }

  // 合并同一年内的多个周
  const yearMap = new Map<number, YearGroup>();
  for (const y of years) {
    if (!yearMap.has(y.year)) {
      yearMap.set(y.year, { year: y.year, weeks: [] });
    }
    yearMap.get(y.year)!.weeks.push(...y.weeks);
  }
  return Array.from(yearMap.values()).sort((a, b) => b.year - a.year);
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
