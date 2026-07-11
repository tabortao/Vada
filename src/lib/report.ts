// 报告相关纯函数：占位符渲染 / 周期键生成 / T-1027 时间范围选项 + aggregateToValues

import { toast } from "sonner";

import type {
  PeriodRangeOption,
  ProjectSummary,
  ReportAggregate,
  ReportType,
  TaskSummary,
} from "@/types/report";

/**
 * v2.5.0：4 套默认模板
 *
 * - 从 routes/Reports.tsx 抽离，避免组件文件膨胀
 * - 占位符 key 与 `aggregateToValues` 输出对齐
 * - 模板支持用户编辑（TemplateManagerTab），存 localStorage；本常量仅作"恢复默认"用
 *
 * **v2.5.4 (T-1037) 项目集段升级**：
 * - 每个项目依次显示：阶段 / 周期内完成数 / 总数 / 完成率 / 用时 / 全局占比
 * - 项目下用 2 空格缩进挂载「已完成 / 进行中」具体任务（来自 `groupTasksByProject`）
 * - 用户可在 UI 中通过 `TemplateManagerTab` 自定义，本常量仅作"恢复默认"用
 */
export const defaultTemplates: Record<ReportType, string> = {
  weekly: `# 周报（{{报告周期}}）

> 生成日期：{{生成日期}}
> 作者：{{作者}}

## 本周完成

{{本周完成任务列表}}

## 进行中

{{进行中任务列表}}

## 数据

- 完成任务：{{完成任务数}} / {{总任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}（{{专注次数}} 次，平均 {{平均专注时长}}）
- 平均能量：{{能量均值}}

## 项目集

{{项目集}}

> 每个项目依次展示：阶段 · 周期内已完成/总数 · 完成率 · 用时 · 全局占比；
> 项目下挂载「已完成 / 进行中」具体任务清单。

## 用时占比（含收件箱）

{{用时占比}}

> 收件箱：{{收件箱用时}}（{{收件箱时间占比}}）

## 下周计划

{{下周计划列表}}

## 需协调

{{需协调事项}}
`,
  monthly: `# 月报（{{报告周期}}）

> 生成日期：{{生成日期}}

## 本月完成

{{本周完成任务列表}}

## 数据

- 完成任务：{{完成任务数}} / {{总任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}（{{专注次数}} 次）
- 平均能量：{{能量均值}}

## 项目状态

{{项目集}}

> 每个项目依次展示：阶段 · 周期内已完成/总数 · 完成率 · 用时 · 全局占比；
> 项目下挂载「已完成 / 进行中」具体任务清单。

## 用时占比（含收件箱）

{{用时占比}}

> 收件箱：{{收件箱用时}}（{{收件箱时间占比}}）

## 收款

合同金额 {{合同金额}} · 已收款 {{已收款}} · 待收款 {{待收款}}（收款率 {{收款率}}）

## 下月计划

{{下周计划列表}}
`,
  yearly: `# 年报（{{报告周期}}）

> 生成日期：{{生成日期}}

## 全年数据

- 总任务：{{总任务数}}
- 完成：{{完成任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}（{{专注次数}} 次）
- 平均能量：{{能量均值}}

## 项目集

{{项目集}}

> 每个项目依次展示：阶段 · 周期内已完成/总数 · 完成率 · 用时 · 全局占比；
> 项目下挂载「已完成 / 进行中」具体任务清单。

## 用时占比（含收件箱）

{{用时占比}}

> 收件箱：{{收件箱用时}}（{{收件箱时间占比}}）

## 亮点

{{本周亮点}}

## 不足

{{遇到的问题}}

## 明年重点

{{下周重点}}
`,
  adhoc: `# 报告（{{报告周期}}）

> 生成日期：{{生成日期}}

## 内容

{{本周完成任务列表}}

## 数据

- 完成任务：{{完成任务数}} / {{总任务数}}
- 专注总时长：{{专注总时长}}（{{专注次数}} 次）

## 项目集

{{项目集}}

> 每个项目依次展示：阶段 · 周期内已完成/总数 · 完成率 · 用时 · 全局占比；
> 项目下挂载「已完成 / 进行中」具体任务清单。

## 用时占比（含收件箱）

{{用时占比}}

> 收件箱：{{收件箱用时}}（{{收件箱时间占比}}）
`,
  risk: `# 风险扫描（{{报告周期}}）

> 生成日期：{{生成日期}}

## 风险清单

{{逾期任务列表}}

## 数据

- 总任务：{{总任务数}}
- 完成：{{完成任务数}}（{{完成率}}）
`,
};

/**
 * 替换模板中的 `{{key}}` 占位符
 *
 * - `values` 中缺失的 key 保留原样
 * - 非字符串值调用 `String(value)` 序列化
 *
 * @example
 * renderTemplate("# {{项目名称}}", { 项目名称: "Vada" })  // "# Vada"
 */
export function renderTemplate(
  template: string,
  values: Record<string, string | number | boolean | null | undefined>,
): string {
  let out = template;
  for (const [k, v] of Object.entries(values)) {
    const token = `{{${k}}}`;
    const val = v == null ? "" : String(v);
    out = out.split(token).join(val);
  }
  return out;
}

/**
 * 提取模板中所有 `{{key}}` 占位符 key（去重，保持出现顺序）
 */
export function extractPlaceholderKeys(template: string): string[] {
  const re = /\{\{([^}]+)\}\}/g;
  const seen = new Set<string>();
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(template)) !== null) {
    const key = m[1].trim();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

/** 周报的 period_key（ISO 周）：`2026-W28` */
export function weeklyPeriodKey(date: Date = new Date()): string {
  return isoWeekKey(date);
}

/** 月报的 period_key：`2026-07` */
export function monthlyPeriodKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** 年报的 period_key：`2026` */
export function yearlyPeriodKey(date: Date = new Date()): string {
  return String(date.getFullYear());
}

/**
 * 根据报告类型 + 基准日期计算 period_start / period_end
 */
export function reportPeriodRange(
  reportType: string,
  date: Date = new Date(),
): { start: string; end: string } {
  switch (reportType) {
    case "weekly":
      return isoWeekRangeFromDate(date);
    case "monthly":
      return monthRangeFromDate(date);
    case "yearly":
      return yearRangeFromDate(date);
    default:
      // 临时 / 风险扫描：默认取最近 7 天
      return last7DaysRange(date);
  }
}

/** ISO 周：返回该周周一到周日的 YYYY-MM-DD */
function isoWeekRangeFromDate(date: Date): { start: string; end: string } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  const mon = new Date(d);
  mon.setUTCDate(d.getUTCDate() - (day - 1));
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);
  return {
    start: formatDate(mon),
    end: formatDate(sun),
  };
}

/** 月：YYYY-MM-01 → YYYY-MM-最后一天 */
function monthRangeFromDate(date: Date): { start: string; end: string } {
  const y = date.getFullYear();
  const m = date.getMonth(); // 0-11
  const last = new Date(y, m + 1, 0).getDate();
  return {
    start: `${y}-${String(m + 1).padStart(2, "0")}-01`,
    end: `${y}-${String(m + 1).padStart(2, "0")}-${String(last).padStart(2, "0")}`,
  };
}

/** 年：YYYY-01-01 → YYYY-12-31 */
function yearRangeFromDate(date: Date): { start: string; end: string } {
  const y = date.getFullYear();
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

/** 最近 7 天：today - 6 → today */
function last7DaysRange(date: Date): { start: string; end: string } {
  const end = new Date(date);
  const start = new Date(date);
  start.setDate(start.getDate() - 6);
  return { start: formatDate(start), end: formatDate(end) };
}

/** ISO 周编号（用于周报默认键）：`2026-W28` */
function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/** 形如 `2026-07-08` 的日期字符串 */
function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// =============================================================================
// T-1027 时间范围选项 + aggregateToValues（v2.4.0）
// =============================================================================

/**
 * 推算 `n` 周后的日期（基于 ISO 周，n 为负数表示回溯）
 *
 * @example
 * shiftWeek(new Date(2026, 6, 8), -1)  // 2026-07-01（上周一）
 * shiftWeek(new Date(2026, 6, 8), 0)   // 2026-07-08（本周期内任意日期 → 返回该周周一）
 */
export function shiftWeek(date: Date, n: number): Date {
  const r = isoWeekRangeFromDate(date);
  const mon = new Date(r.start);
  mon.setDate(mon.getDate() + n * 7);
  return mon;
}

/**
 * 推算 `n` 个月后的日期
 *
 * @example
 * shiftMonth(new Date(2026, 6, 8), -1)  // 2026-06-08
 * shiftMonth(new Date(2026, 6, 8), 1)   // 2026-08-08
 */
export function shiftMonth(date: Date, n: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + n);
  return d;
}

/**
 * 推算 `n` 年后的日期
 *
 * @example
 * shiftYear(new Date(2026, 6, 8), -1)  // 2025-07-08
 * shiftYear(new Date(2026, 6, 8), 1)   // 2027-07-08
 */
export function shiftYear(date: Date, n: number): Date {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + n);
  return d;
}

/** 取得 baseDate 所在 ISO 周的 Monday */
function weekStartOf(date: Date): Date {
  const r = isoWeekRangeFromDate(date);
  return new Date(r.start);
}

/**
 * 生成最近 N 周的选项（默认 12 周；含 baseDate 所在周；按时间倒序）
 *
 * @example
 * weekOptions(new Date(2026, 6, 8)).length  // 12
 * weekOptions()[0].key  // "2026-W28"
 */
export function weekOptions(baseDate: Date = new Date(), n = 12): PeriodRangeOption[] {
  const out: PeriodRangeOption[] = [];
  const cur = weekStartOf(baseDate);
  for (let i = 0; i < n; i++) {
    const d = new Date(cur);
    d.setDate(cur.getDate() - i * 7);
    const range = isoWeekRangeFromDate(d);
    out.push({
      key: isoWeekKey(d),
      label: `${isoWeekKey(d).slice(0, 4)} 第 ${parseInt(isoWeekKey(d).slice(6), 10)} 周（${range.start.slice(5)} ~ ${range.end.slice(5)}）`,
      start: range.start,
      end: range.end,
    });
  }
  return out;
}

/**
 * 生成最近 N 个月的选项（默认 12 个月；按时间倒序）
 *
 * @example
 * monthOptions()[0].key  // "2026-07"
 */
export function monthOptions(baseDate: Date = new Date(), n = 12): PeriodRangeOption[] {
  const out: PeriodRangeOption[] = [];
  for (let i = 0; i < n; i++) {
    const d = shiftMonth(baseDate, -i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const last = new Date(y, d.getMonth() + 1, 0).getDate();
    out.push({
      key: `${y}-${m}`,
      label: `${y}-${m}（${m}-01 ~ ${m}-${String(last).padStart(2, "0")}）`,
      start: `${y}-${m}-01`,
      end: `${y}-${m}-${String(last).padStart(2, "0")}`,
    });
  }
  return out;
}

/**
 * 生成年份选项（默认当前年 ± 3，共 7 年；按时间倒序）
 *
 * @example
 * yearOptions(new Date(2026, 6, 8)).length  // 7
 */
export function yearOptions(baseDate: Date = new Date(), radius = 3): PeriodRangeOption[] {
  const out: PeriodRangeOption[] = [];
  const y = baseDate.getFullYear();
  for (let i = radius; i >= -radius; i--) {
    const year = y + i;
    out.push({
      key: String(year),
      label: `${year}（01-01 ~ 12-31）`,
      start: `${year}-01-01`,
      end: `${year}-12-31`,
    });
  }
  return out;
}

/**
 * 临时报告起止日期规范化
 *
 * - 入参可为 Date / 字符串 / undefined（None）
 * - 校验 start <= end
 *
 * @returns `{start, end}` ISO 字符串；入参无效返回 null
 */
export function adhocRange(
  start: Date | string | null | undefined,
  end: Date | string | null | undefined,
): { start: string; end: string } | null {
  if (!start || !end) return null;
  const s = typeof start === "string" ? start : formatDate(start);
  const e = typeof end === "string" ? end : formatDate(end);
  if (s.trim() === "" || e.trim() === "") return null;
  if (s > e) return null;
  return { start: s, end: e };
}

/**
 * 将任务摘要数组序列化为多行 Markdown
 *
 * - 空数组 → "无"
 * - 每行格式："- {title}" 或 "- {title}（{project_name}）"（有项目时）
 * - 状态映射：`done` → ✅ / `doing` → 🔄 / `todo` → ⭕ / `overdue` → ⚠️
 */
export function tasksToMarkdown(
  tasks: TaskSummary[],
  options: { statusEmoji?: boolean } = {},
): string {
  if (!tasks || tasks.length === 0) return "无";
  const withEmoji = options.statusEmoji !== false;
  return tasks
    .map((t, i) => {
      const idx = `${i + 1}.`;
      const emoji = withEmoji ? `${statusEmoji(t.status)} ` : "";
      const project = t.project_name ? `（${t.project_name}）` : "";
      return `${idx} ${emoji}${t.title}${project}`;
    })
    .join("\n");
}

function statusEmoji(status: string): string {
  switch (status) {
    case "done":
      return "✅";
    case "doing":
      return "🔄";
    case "overdue":
      return "⚠️";
    default:
      return "⭕";
  }
}

/**
 * 把项目集序列化为多行 Markdown（v2.5.2 / T-1033 → v2.5.4 / T-1037 增强）
 *
 * - 空数组 → "无"
 * - 全局模式（`mode: "global"`，默认）：每个项目列出 **任务数 / 完成率 / 用时 / 占比** 4 项
 *   - 格式：`- {name} · {phase} · {已完成}/{总数} · 完成率{progress}% · 用时{used} · 占比{share}%`
 *   - 示例：`- 海绵 · 施工 · 5/8 · 完成率 62.5% · 用时 3.5h · 占比 35.0%`
 * - 单项目模式（`mode: "single"`）：只显示任务数 / 完成率 / 用时（占比=100% 恒成立，省略）
 *   - 格式：`- {name} · {phase} · {已完成}/{总数} · 完成率{progress}% · 用时{used}`
 * - **v2.5.4 (T-1037) 新增**：传入 `taskByProject` 时，在每个项目下用 2 空格缩进列出
 *   已完成 / 进行中的具体任务标题（用 `tasksToMarkdown` 的 emoji 风格）
 *   - 仅列出有项目的任务（inbox 任务 `project_id = null` 会被忽略）
 *   - 任务数 0 时不渲染子列表
 * - 无 phase 时省略 ` · {phase}` 段
 * - 用时格式：< 60 分钟 → "{min} 分钟"；≥ 60 分钟 → "{h} 小时 {m} 分钟"（更直观）
 * - 任务数 0（周期内无活动）时省略 `· X/Y` 段
 * - 与 `tasksToMarkdown` 行为对齐（空 → "无"）
 */
export function projectsToMarkdown(
  projects: ProjectSummary[],
  options: {
    mode?: "global" | "single";
    /** v2.5.4：按 project_id 分组的任务（用于在每个项目下显示子任务列表） */
    taskByProject?: ProjectTaskGroup;
  } = {},
): string {
  if (!projects || projects.length === 0) return "无";
  const mode = options.mode ?? "global";

  return projects
    .map((p) => {
      const phaseSeg = p.phase ? ` · ${p.phase}` : "";
      const taskSeg = renderTaskSeg(p);
      const timeSeg = renderTimeSeg(p.focus_minutes ?? 0);
      // v2.5.4 (T-1037)：占比 = 0 时省略（无专注 / 总专注 0 时会出现）
      const shareSeg =
        mode === "global" &&
        typeof p.focus_share === "number" &&
        p.focus_share > 0
          ? ` · 占比 ${p.focus_share.toFixed(1)}%`
          : "";
      const head = `- ${p.name}${phaseSeg}${taskSeg} · 完成率 ${p.progress.toFixed(1)}%${timeSeg}${shareSeg}`;

      // v2.5.4：子任务列表（缩进 2 空格）
      const childTasks = options.taskByProject?.get(p.id);
      if (!childTasks || (childTasks.completed.length === 0 && childTasks.in_progress.length === 0)) {
        return head;
      }
      const childLines: string[] = [];
      if (childTasks.completed.length > 0) {
        childLines.push(`  - 已完成（${childTasks.completed.length}）：`);
        for (const t of childTasks.completed) {
          childLines.push(`    - ✅ ${t.title}`);
        }
      }
      if (childTasks.in_progress.length > 0) {
        childLines.push(`  - 进行中（${childTasks.in_progress.length}）：`);
        for (const t of childTasks.in_progress) {
          childLines.push(`    - 🔄 ${t.title}`);
        }
      }
      return [head, ...childLines].join("\n");
    })
    .join("\n");
}

/** v2.5.4 (T-1037)：按 project_id 分组的任务 */
export interface ProjectTaskGroup {
  get(projectId: string):
    | { completed: TaskSummary[]; in_progress: TaskSummary[] }
    | undefined;
}

/**
 * v2.5.4 (T-1037)：从 `ReportAggregate.completed_tasks` + `in_progress_tasks`
 * 按 `project_id` 分组，用于在 `projectsToMarkdown` 的子任务列表中显示。
 *
 * - 忽略 `project_id = null`（inbox 任务，不归属于任何项目）
 * - 单一来源：完全复用 aggregate 已有的 completed / in_progress 任务，不增加 IPC 字段
 */
export function groupTasksByProject(agg: ReportAggregate): ProjectTaskGroup {
  const map = new Map<string, { completed: TaskSummary[]; in_progress: TaskSummary[] }>();
  const ensure = (pid: string) => {
    let e = map.get(pid);
    if (!e) {
      e = { completed: [], in_progress: [] };
      map.set(pid, e);
    }
    return e;
  };
  for (const t of agg.completed_tasks ?? []) {
    if (t.project_id) ensure(t.project_id).completed.push(t);
  }
  for (const t of agg.in_progress_tasks ?? []) {
    if (t.project_id) ensure(t.project_id).in_progress.push(t);
  }
  return {
    get: (pid: string) => map.get(pid),
  };
}

/** v2.5.4：渲染「已完成/总数」段；任务总数为 0 时省略 */
function renderTaskSeg(p: ProjectSummary): string {
  const completed = p.task_completed ?? 0;
  const total = p.task_total ?? 0;
  if (total <= 0) return "";
  return ` · ${completed}/${total}`;
}

/** v2.5.4：渲染「用时」段；专注 0 分钟时省略 */
function renderTimeSeg(minutes: number): string {
  if (minutes <= 0) return "";
  if (minutes < 60) return ` · 用时 ${minutes} 分钟`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? ` · 用时 ${h} 小时 ${m} 分钟` : ` · 用时 ${h} 小时`;
}

/**
 * 把 `ReportAggregate` 扁平化为 `Record<string, string | number | boolean | null>`，
 * 喂给 `renderTemplate(template, values)` 渲染。
 *
 * - 标量字段（task_total / completion_rate / focus_* / energy_* / 收款四联）直接映射
 * - Vec 字段（5 类任务）通过 `tasksToMarkdown` 序列化为多行 Markdown
 * - `project` Option → 展开为 `项目名称` / `项目阶段` / `项目完成率`（None 时填空字符串）
 * - `projects` Vec（v2.5.2）→ 序列化为 `项目集`（多行 Markdown 列表）
 * - 空数据兜底：Vec → "无"；数字 → 0；比率 → 0.0；Optional → ""
 *
 * 占位符 key 与 4 套预置模板保持一致，详见 [Reports.tsx] `defaultTemplateFor`。
 */
export function aggregateToValues(
  agg: ReportAggregate,
): Record<string, string | number | boolean | null> {
  // 项目字段（None 时给空字符串兜底）
  const projectName = agg.project?.name ?? "";
  const projectPhase = agg.project?.phase ?? "";
  const projectProgress = agg.project ? agg.project.progress : 0;

  return {
    // 基础字段
    报告周期: agg.report_period,
    报告类型: agg.report_type_label,
    生成日期: agg.generated_at,
    作者: agg.author,
    // 任务列表
    本周完成任务列表: tasksToMarkdown(agg.completed_tasks),
    进行中任务列表: tasksToMarkdown(agg.in_progress_tasks),
    新建任务列表: tasksToMarkdown(agg.new_tasks),
    逾期任务列表: tasksToMarkdown(agg.overdue_tasks),
    下周计划列表: tasksToMarkdown(agg.next_plan_tasks),
    本周亮点: tasksToMarkdown(agg.completed_tasks), // 周报模板兼容别名
    遇到的问题: tasksToMarkdown(agg.overdue_tasks), // 周报模板兼容别名
    下周重点: tasksToMarkdown(agg.next_plan_tasks), // 周报模板兼容别名
    需协调事项: "无", // 无数据源，固定 "无"
    // 任务统计
    总任务数: agg.task_total,
    完成任务数: agg.task_completed,
    完成率: `${agg.completion_rate.toFixed(1)}%`,
    // 专注统计
    专注总时长: `${agg.focus_total_minutes} 分钟`,
    专注次数: agg.focus_session_count,
    平均专注时长: `${agg.focus_avg_minutes.toFixed(1)} 分钟`,
    // 能量统计
    能量均值: agg.energy_avg.toFixed(1),
    能量最高日: agg.energy_max_day ?? "无",
    能量最低日: agg.energy_min_day ?? "无",
    // 项目 / 收款
    项目名称: projectName,
    项目阶段: projectPhase,
    项目完成率: projectProgress.toFixed(1),
    // v2.5.2：项目集（多项目时列出全部；单项目时也是 1 行）
    // v2.5.4 (T-1037)：
    //   1. mode 根据是否有 `project` Option 判定 → 单项目模式省略占比
    //   2. 传 taskByProject，让每个项目下挂载「已完成/进行中」具体任务（用 `groupTasksByProject` 提取）
    项目集: projectsToMarkdown(agg.projects ?? [], {
      mode: agg.project ? "single" : "global",
      taskByProject: groupTasksByProject(agg),
    }),
    合同金额: `${agg.contract_amount.toFixed(2)}`,
    已收款: `${agg.received_amount.toFixed(2)}`,
    待收款: `${agg.pending_amount.toFixed(2)}`,
    收款率: `${agg.received_rate.toFixed(1)}%`,
    // v2.5.5 (T-1038) 收件箱时间统计
    收件箱用时: formatFocusDuration(agg.inbox_focus_minutes ?? 0),
    收件箱时间占比: `${(agg.inbox_focus_share ?? 0).toFixed(1)}%`,
    用时占比: buildTimeShareMarkdown(agg),
  };
}

/**
 * v2.5.5 (T-1038)：渲染收件箱 / 各项目时间占比 Markdown 列表
 *
 * - 格式：`- 收件箱: 30.0%（5 小时）` / `- Vada: 50.0%（3 小时 30 分钟）`
 * - 排序：按占比降序（专注 0 的项省略）
 * - 单项目模式：仍展示「收件箱 + 该项目」2 行
 * - 无专注时返回 "无"
 *
 * 实现说明：
 * - 复用 `agg.inbox_focus_minutes` / `agg.inbox_focus_share`（后端已聚合）
 * - 复用 `agg.projects` 中各项目的 `focus_minutes` / `focus_share`
 * - 不增加新字段，纯前端组合
 */
function buildTimeShareMarkdown(agg: ReportAggregate): string {
  type Item = { name: string; minutes: number; share: number };
  const items: Item[] = [];

  // 收件箱
  const inboxMin = agg.inbox_focus_minutes ?? 0;
  const inboxShare = agg.inbox_focus_share ?? 0;
  if (inboxMin > 0) {
    items.push({ name: "收件箱", minutes: inboxMin, share: inboxShare });
  }

  // 各项目
  for (const p of agg.projects ?? []) {
    const min = p.focus_minutes ?? 0;
    const share = p.focus_share ?? 0;
    if (min > 0) {
      items.push({ name: p.name, minutes: min, share });
    }
  }

  if (items.length === 0) return "无";
  items.sort((a, b) => b.share - a.share);
  return items
    .map(
      (it) =>
        `- ${it.name}: ${it.share.toFixed(1)}%（${formatFocusDuration(it.minutes)}）`,
    )
    .join("\n");
}

/** v2.5.5 (T-1038)：复用 `renderTimeSeg` 的时间格式（去前缀"· 用时"） */
function formatFocusDuration(minutes: number): string {
  if (minutes <= 0) return "0 分钟";
  if (minutes < 60) return `${minutes} 分钟`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h} 小时 ${m} 分钟` : `${h} 小时`;
}

// =============================================================================
// T-1039 / v2.5.6：AI 提示词管理（前端 localStorage 持久化）
// =============================================================================

/**
 * v2.5.6 / T-1039：默认 AI 提示词（前端版本）
 *
 * - 与后端 `src-tauri/src/ai/prompts.rs::DEFAULT_AI_PROMPT_*` 内容保持一致
 * - 后端 const 字符串末尾会带 `\n`（Rust const 不允许 `.trim()`），前端版本手动 trim
 *   便于 UI 文本框显示更干净
 * - 用户在「模板管理 → AI 提示词」Tab 编辑后存 localStorage
 *
 * **同步约定**：
 * - 改后端 `prompts.rs` 的内容时，必须同步改这里（前端"恢复默认"按钮依赖）
 * - 改完后务必跑 `pnpm test:run` 验证 `defaultAiPrompts` 单元测试
 */
export const defaultAiPrompts: Record<ReportType, string> = {
  weekly: `请基于以下【真实周期数据】生成一份**有总结性、有洞察**的周报（Markdown 格式），覆盖 {{报告周期}}（{{周期起}} ~ {{周期止}}）一周的工作。

## 与「模板生成」的本质区别
模板生成只是把数据填进结构，**AI 真生成必须主动消化数据**：
- 读懂趋势（这周和上周比是好了还是差了？）
- 识别风险（逾期任务 / 低能量 / 收件箱占比过高等异常）
- 提炼亮点（哪件事做得最好？为什么？）
- 给出可执行建议（**具体到"周三前联系 X"**，不要"加快推进"等空话）

## 输出结构建议（可微调）
# 周报（{{报告周期}}）
> 生成日期：{{生成日期}}
> 作者：{{作者}}

## 本周完成
基于「本周完成任务列表」数据，每条任务用「- ✅ 标题（项目名）」格式列出。
**章节末尾加一句「💡 总结」**：从完成情况中提炼 1-2 句洞察（如"完成率较上周提升 X%"）。

## 进行中
基于「进行中任务列表」数据，列出当前在做的关键任务。
**对停滞超过 3 天的任务主动加 ⚠️ 标记**。

## 数据概览
- 完成任务：{{完成任务数}} / {{总任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}（{{专注次数}} 次，平均 {{平均专注时长}}）
- 平均能量：{{能量均值}}
- 收件箱用时：{{收件箱用时}}（占比 {{收件箱时间占比}}）

> 💡 数据洞察：专注时长 / 能量 / 收件箱占比之间有没有相关性？挑 1 个值得说的发现。

## 用时占比（含收件箱）
基于「用时占比」数据，按 \`- 项目名: 占比%（用时）\` 格式列出收件箱 + 各项目。
**收件箱占比 > 30% 时主动在后面写「⚠️ 收件箱时间占比偏高，建议聚焦项目」**。

## 下周计划
基于「下周计划列表」数据，列出下周计划做的关键事项。
**每条加上明确的「截止日 / 验收标准」**。

## 需协调
基于「逾期任务列表」+ 数据中可见的障碍，列出本周需要协调 / 推动的事项。
**每条写清楚"卡在哪 / 需要谁 / 什么时间前解决"**。

## 要求
- 语气专业简洁，适合发给上级或客户
- 数据必须从下方 JSON 中读取
- 关键数字（如完成率）保留 1 位小数
- **不要复述数据，要解释数据**（"完成率 70% 偏低" 而非 "完成率 70%"）`,
  monthly: `请基于以下【真实周期数据】生成一份**有总结性、有洞察**的月报（Markdown 格式），覆盖 {{报告周期}}（{{周期起}} ~ {{周期止}}）一个月的工作。

## 与「模板生成」的本质区别
模板生成只是把数据填进结构，**AI 真生成必须主动消化数据**：
- 月度趋势分析（这月和上月比哪里进步 / 退步？）
- 项目健康度评估（哪些项目健康 / 哪些需要拉一把？）
- 收款风险预警（待收款 > X 时主动标红）
- 下月重点事项（不是简单列计划，而是推导策略）

## 输出结构建议
# 月报（{{报告周期}}）
> 生成日期：{{生成日期}}

## 本月完成
基于「本周完成任务列表」数据（聚合自本月所有周报），列出本月完成的关键任务。
**章节末尾加「💡 月度总结」**：从完成情况中提炼本月工作主题（如"本月是项目交付月"）。

## 数据概览
- 完成任务：{{完成任务数}} / {{总任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}（{{专注次数}} 次）
- 平均能量：{{能量均值}}

> 💡 数据洞察：本月专注时长 / 完成率 / 能量是否呈相关趋势？挑 1 个值得说的发现。

## 项目状态
基于「项目集」数据，每个项目一行，包含：阶段 / 周期内已完成/总数 / 完成率 / 用时 / 全局占比。
**对完成率 < 30% 或用时占比 < 5% 的项目主动标 ⚠️ 风险**。

## 用时占比（含收件箱）
按 \`- 项目名: 占比%（用时）\` 格式列出收件箱 + 各项目（按占比降序）。
**收件箱占比 > 25% 时主动建议「本月收件箱占比偏高，建议下月控制」**。

## 收款
合同金额 {{合同金额}} · 已收款 {{已收款}} · 待收款 {{待收款}}（收款率 {{收款率}}）
**待收款 > 1 万或收款率 < 50% 时主动加 ⚠️ 风险预警**。

## 下月计划
基于「下周计划列表」数据，列出下月关键事项。
**每条写明"对哪件事 / 什么时间前 / 验收标准"**。

## 要求
- 关注月度趋势而非周内细节
- 对未达标的项目给出简洁的根因分析
- **不要复述数据，要解释数据背后的故事**`,
  yearly: `请基于以下【真实周期数据】生成一份**有战略高度、有年度洞察**的年报（Markdown 格式），覆盖 {{报告周期}}（{{周期起}} ~ {{周期止}}）一年的工作。

## 与「模板生成」的本质区别
模板生成只是把数据填进结构，**AI 真生成必须主动消化数据**：
- 战略视角（这年的核心主题是什么？关键转折点在哪？）
- 项目组合分析（哪些项目值得继续投入 / 哪些应该止损？）
- 个人成长轨迹（专注度 / 完成率 / 能量值的年度变化趋势）
- 明年战略建议（基于年度数据推导，不是空想）

## 输出结构建议
# 年报（{{报告周期}}）
> 生成日期：{{生成日期}}

## 全年数据
- 总任务：{{总任务数}}
- 完成：{{完成任务数}}（{{完成率}}）
- 专注总时长：{{专注总时长}}（{{专注次数}} 次）
- 平均能量：{{能量均值}}

> 💡 年度数据洞察：用 1-2 句评价这一年的整体节奏（"高产年" / "转型年" / "蓄势年"）。

## 项目集
基于「项目集」数据，按项目维度列出年度成果（阶段 / 完成率 / 用时 / 占比）。
**对完成率最高 / 最低的 2 个项目分别做 1 句评价**。

## 用时占比（含收件箱）
按 \`- 项目名: 占比%（用时）\` 格式列出收件箱 + 各项目。
**项目集中度（top 3 项目占比）评估：如果 < 50% 建议反思专注度**。

## 亮点
基于「本周亮点」+ 数据中可见的高完成率项目 / 高专注度时段，提取 3-5 个年度亮点。
**每个亮点写"做了什么 + 为什么做得好 + 可复制的经验"**。

## 不足
基于「遇到的问题」+ 数据中可见的低完成率任务 / 长逾期项，提取 2-3 个需改进的方面。
**每个不足写"卡在哪 + 根本原因 + 改进方向"**。

## 明年重点
基于「下周重点」+ 数据趋势，推导明年的核心方向（3-5 条）。
**每条写"对哪类项目 / 为什么 / 衡量标准"**。

## 要求
- 战略视角：不只罗列数据，要分析趋势
- 适合年终复盘 / 战略复盘场景
- **避免空话（"持续优化""加快推进"）；用具体数据 + 案例支撑论点**`,
  adhoc: `请基于以下【真实周期数据】生成一份**有针对性、有洞察**的临时报告（Markdown 格式），覆盖 {{周期起}} ~ {{周期止}} 的工作内容。

## 与「模板生成」的本质区别
临时报告的目的通常是"回应某个具体问题 / 给某个具体人看"。
**AI 真生成必须主动消化数据，给出针对性的总结**，而不是简单堆砌。

## 输出结构建议
# 报告（{{报告周期}}）
> 生成日期：{{生成日期}}

## 内容
基于「本周完成任务列表」+「进行中任务列表」数据，列出该周期内的关键工作。
**章节末尾加「💡 核心结论」**：用 1-2 句回答"这段时间最值得说的一件事"。

## 数据
- 完成任务：{{完成任务数}} / {{总任务数}}
- 专注总时长：{{专注总时长}}（{{专注次数}} 次）

> 💡 数据洞察：从数据中挑 1 个值得说的发现。

## 项目集
基于「项目集」数据，列出涉及的项目（阶段 / 完成率 / 用时）。
**对完成率异常（< 30% 或 > 90%）的项目做 1 句评价**。

## 用时占比（含收件箱）
按 \`- 项目名: 占比%（用时）\` 格式列出收件箱 + 各项目。

## 要求
- 灵活自由：根据用户实际需求调整章节
- 数据从 JSON 中读取，不要编造
- **主动回答"为什么"和"接下来怎么办"，不要只罗列"做了什么"**`,
  risk: `请基于以下【真实周期数据】生成一份**风险扫描报告**，识别逾期任务、低完成率项目、长期未推进的领域。

## 与「模板生成」的本质区别
**AI 真生成必须主动诊断**：
- 哪些风险最紧急（按"对项目进度的影响"排序，不是按时间）
- 每个风险背后的根本原因（不要只看症状）
- 具体的止损 / 改进建议（"谁 / 什么时间 / 做什么"）

## 输出结构
# 风险扫描（{{报告周期}}）

> 💡 整体评估：当前项目组合健康度（A/B/C/D 四档） + 1 句解释

## 高风险（必须本周处理）
基于「逾期任务列表」+ 长期低能量 + 长期未专注的任务，每条风险写：
- **症状**：什么数据异常
- **根本原因**：为什么会这样
- **影响范围**：影响哪个项目 / 多少任务
- **建议行动**：具体谁、什么时间前、做什么

## 中风险（本月处理）
同上结构，按紧急度排序。

## 低风险（持续观察）
异常但不紧急，1-2 句描述 + 监控建议。

## 项目风险
- 完成率 < 30% 的项目：列出 + 1 句评估
- 用时占比 < 5% 但任务积压多的项目：列出 + 1 句评估

## 建议
基于以上风险给出 3-5 条具体改进建议（"谁 / 什么时间 / 做什么"）。`,
};

/** AI 提示词 localStorage key 模板前缀 */
const AI_PROMPT_STORAGE_PREFIX = "vada.report.ai_prompts.";

/**
 * 读取指定类型的 AI 提示词
 *
 * 优先级：localStorage → `defaultAiPrompts[type]`
 *
 * - 隐私模式 / localStorage 不可用 → 静默回退到默认
 * - 用户清除 localStorage → 自动回退到默认
 *
 * @example
 * loadAiPrompt("weekly")  // 用户编辑过则返回用户版本；否则返回默认周报提示词
 */
export function loadAiPrompt(type: ReportType): string {
  try {
    const stored = localStorage.getItem(AI_PROMPT_STORAGE_PREFIX + type);
    if (stored != null && stored.length > 0) return stored;
  } catch {
    // 隐私模式 / 配额满 → 静默回退
  }
  return defaultAiPrompts[type];
}

/**
 * 保存 AI 提示词到 localStorage
 *
 * - 失败 → 弹 toast 提示（不阻塞 UI）
 * - 空字符串也允许保存（用户主动清空）
 */
export function saveAiPrompt(type: ReportType, content: string): void {
  try {
    localStorage.setItem(AI_PROMPT_STORAGE_PREFIX + type, content);
  } catch (e) {
    toast.error("AI 提示词保存失败：" + (e as Error).message);
  }
}

/**
 * 清除指定类型的 AI 提示词（恢复默认时调用）
 *
 * - 删除 localStorage 后下次 `loadAiPrompt` 会自动回退到 `defaultAiPrompts[type]`
 * - 失败（隐私模式）→ 不弹错；用户刷新页面后会发现还没恢复（已知限制）
 */
export function clearAiPrompt(type: ReportType): void {
  try {
    localStorage.removeItem(AI_PROMPT_STORAGE_PREFIX + type);
  } catch {
    // 静默忽略
  }
}
