/**
 * 任务分组纯函数（v2.27.0）
 *
 * 把任务台列表视图的活跃任务按 4 种维度分组：
 * - `none`     无分组 → 单个扁平列表
 * - `project`  按项目分组（收件箱置顶，其余按名升序）
 * - `status`   按状态分组（按状态字典顺序，空桶过滤）
 * - `priority` 按优先级分组（P0→P3，空桶过滤）
 *
 * 设计要点：
 * - 纯函数：不修改入参数组（拷贝），无副作用，便于单测
 * - 空输入统一返回单个空分组，保证调用方 `groups.map(...)` 始终可渲染
 * - 取代 [src/routes/Tasks.tsx](../routes/Tasks.tsx) 原内联的 `groupByProject`（v2.27.0 抽出）
 */
import type { Task } from "@/types/task";
import { PRIORITY_LABELS } from "@/lib/format";

/** 分组键枚举（与后端 Settings.task_list_group_by 对齐） */
export type TaskGroupKey = "none" | "project" | "status" | "priority";

/** 分组结果单元 */
export interface TaskGroup {
  /** 分组唯一键（用于 React key；收件箱 = "_inbox"） */
  key: string;
  /** 分组显示标签（项目名 / 状态中文名 / "P0 紧急" 等） */
  label: string;
  /** 该分组下的任务（保持入参相对顺序） */
  tasks: Task[];
}

/** statusOptions 的最小结构类型（与 useTaskStatusOptions 返回值结构兼容） */
export interface GroupStatusOption {
  value: string;
  label: string;
}

/** groupByTasks 入参选项 */
export interface GroupByOptions {
  /** 项目列表（id → name）；分组模式 project 用 */
  projects: { id: string; name: string }[];
  /** 状态字典选项（按 sort_order 升序）；分组模式 status 用 */
  statusOptions: GroupStatusOption[];
}

/** 空输入兜底：返回单个空分组，保证 UI 始终可 map */
const EMPTY_GROUP: TaskGroup = { key: "_all", label: "全部任务", tasks: [] };

/**
 * 按指定维度对任务分组
 *
 * @param tasks 待分组任务（不修改入参）
 * @param groupKey 分组键
 * @param opts 项目列表 + 状态选项
 * @returns 分组数组（空输入返回单个空分组）
 */
export function groupByTasks(
  tasks: Task[],
  groupKey: TaskGroupKey,
  opts: GroupByOptions,
): TaskGroup[] {
  if (tasks.length === 0) return [{ ...EMPTY_GROUP, tasks: [] }];

  switch (groupKey) {
    case "none":
      return [{ key: "_all", label: "全部任务", tasks: [...tasks] }];
    case "project":
      return groupByProject(tasks, opts.projects);
    case "status":
      return groupByStatus(tasks, opts.statusOptions);
    case "priority":
      return groupByPriority(tasks);
    default:
      return [{ key: "_all", label: "全部任务", tasks: [...tasks] }];
  }
}

/** 按项目分组：收件箱（project_id=null）置顶，其余按项目名升序 */
function groupByProject(
  tasks: Task[],
  projects: { id: string; name: string }[],
): TaskGroup[] {
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const buckets = new Map<string | null, Task[]>();
  for (const t of tasks) {
    const k = t.project_id;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(t);
  }
  const groups: TaskGroup[] = [];
  for (const [k, list] of buckets) {
    const label =
      k == null ? "收件箱" : projectMap.get(k) ?? "已删除项目";
    groups.push({ key: k ?? "_inbox", label, tasks: list });
  }
  // 排序：收件箱置顶，其余按 label localeCompare
  groups.sort((a, b) => {
    if (a.key === "_inbox") return -1;
    if (b.key === "_inbox") return 1;
    return a.label.localeCompare(b.label);
  });
  return groups;
}

/** 按状态分组：按 statusOptions 顺序，空桶过滤；未知状态追加在末尾 */
function groupByStatus(tasks: Task[], statusOptions: GroupStatusOption[]): TaskGroup[] {
  const buckets = new Map<string, Task[]>();
  for (const t of tasks) {
    const v = t.status || "_unknown";
    if (!buckets.has(v)) buckets.set(v, []);
    buckets.get(v)!.push(t);
  }
  const groups: TaskGroup[] = [];
  const knownValues = new Set<string>();
  for (const s of statusOptions) {
    knownValues.add(s.value);
    const list = buckets.get(s.value);
    if (!list || list.length === 0) continue; // 过滤空桶
    groups.push({ key: `status:${s.value}`, label: s.label, tasks: list });
  }
  // 兜底：脏数据（status 不在字典里）→ label 回退为原 value，追加在末尾
  for (const [v, list] of buckets) {
    if (knownValues.has(v)) continue;
    groups.push({ key: `status:${v}`, label: v, tasks: list });
  }
  return groups;
}

/** 按优先级分组：P0→P3 顺序，空桶过滤；未知优先级追加在末尾 */
function groupByPriority(tasks: Task[]): TaskGroup[] {
  const buckets = new Map<number, Task[]>();
  for (const t of tasks) {
    const p = t.priority;
    if (!buckets.has(p)) buckets.set(p, []);
    buckets.get(p)!.push(t);
  }
  const groups: TaskGroup[] = [];
  const knownPriorities = new Set<number>();
  // PRIORITY_LABELS 的键顺序为 0,1,2,3（对象字面量保持插入顺序）
  for (const p of Object.keys(PRIORITY_LABELS).map(Number)) {
    knownPriorities.add(p);
    const list = buckets.get(p);
    if (!list || list.length === 0) continue; // 过滤空桶
    groups.push({ key: `priority:${p}`, label: PRIORITY_LABELS[p], tasks: list });
  }
  // 兜底：脏数据（priority 不在 0-3 范围）→ 追加在末尾
  for (const [p, list] of buckets) {
    if (knownPriorities.has(p)) continue;
    groups.push({ key: `priority:${p}`, label: `P${p}`, tasks: list });
  }
  return groups;
}
