/**
 * 时间轴分组纯函数（v2.30.7）
 *
 * 把时间轴当前页的任务按用户选择的维度分组：
 * - `none`     不分组（默认）→ 单个扁平列表，保持筛选 / 排序后的顺序
 * - `project`  按项目（收件箱置顶，其余按名升序）
 * - `priority` 按优先级（P0→P3，空桶过滤）
 * - `status`   按状态字典顺序（空桶过滤）
 * - `tag`      按标签（标签顺序 → 空桶过滤 → 无标签最后）
 *
 * 设计要点：
 * - 前 4 种维度直接复用 [groupBy.ts](./groupBy.ts)，保证与列表视图的分组语义完全一致；
 *   `tag` 是时间轴新增维度（列表视图暂未提供），因此在本文件内实现。
 * - 多标签任务会**同时出现在多个标签分组**（与标签的本质一致），而不是只归入第一个标签。
 * - 只带「已删除标签 id」的任务归入「无标签」，避免出现 `tag-deleted` 这类无意义分组。
 * - 纯函数：不修改入参数组，无副作用，便于单测。
 */
import type { Task } from "@/types/task";
import { groupByTasks, type GroupStatusOption } from "@/lib/groupBy";

/** 时间轴分组维度（`tag` 仅时间轴支持） */
export type TimelineGroupKey = "none" | "project" | "priority" | "status" | "tag";

/** 时间轴分组结果单元（结构与 [groupBy.ts](./groupBy.ts) 的 TaskGroup 一致） */
export interface TimelineGroup {
  /** 分组唯一键（React key） */
  key: string;
  /** 分组显示标签（项目名 / 状态名 / "P0 紧急" / 标签名 / 无标签） */
  label: string;
  /** 该分组下的任务（保持入参相对顺序） */
  tasks: Task[];
}

/** groupTimelineTasks 入参选项 */
export interface TimelineGroupOptions {
  projects: { id: string; name: string }[];
  statusOptions: GroupStatusOption[];
  /** 标签列表（按 sort_order 升序；分组顺序即此顺序） */
  tags: { id: string; name: string }[];
}

/** 空输入兜底：单个空分组，保证调用方 `groups.map(...)` 始终可渲染 */
const EMPTY_GROUP: TimelineGroup = { key: "_all", label: "全部任务", tasks: [] };

/**
 * 按指定维度对时间轴任务分组
 *
 * @param tasks 待分组任务（通常是当前页的已筛选任务，不修改入参）
 * @param groupKey 分组维度
 * @param opts 项目 / 状态字典 / 标签列表
 * @returns 分组数组（空输入返回单个空分组）
 */
export function groupTimelineTasks(
  tasks: Task[],
  groupKey: TimelineGroupKey,
  opts: TimelineGroupOptions,
): TimelineGroup[] {
  if (groupKey === "tag") return groupByTag(tasks, opts.tags);
  return groupByTasks(tasks, groupKey, {
    projects: opts.projects,
    statusOptions: opts.statusOptions,
  });
}

/**
 * 按标签分组
 *
 * 顺序：按 `tags` 入参顺序（接口已按 sort_order 升序）→ 只保留有任务的分组 → 「无标签」最后。
 * 多标签任务在每个所属标签分组中都出现；无标签 / 仅含已删除标签 id 的任务归入「无标签」。
 */
function groupByTag(tasks: Task[], tags: { id: string; name: string }[]): TimelineGroup[] {
  if (tasks.length === 0) return [{ ...EMPTY_GROUP, tasks: [] }];

  const knownTagIds = new Set(tags.map((t) => t.id));
  const groups: TimelineGroup[] = [];

  for (const tag of tags) {
    const list = tasks.filter((t) => t.tag_ids.includes(tag.id));
    if (list.length > 0) {
      groups.push({ key: `tag:${tag.id}`, label: tag.name, tasks: list });
    }
  }

  // 无标签 / 只带已删除标签 id：统一归入「无标签」，保证任务不会在分组视图里"消失"
  const untagged = tasks.filter((t) => !t.tag_ids.some((id) => knownTagIds.has(id)));
  if (untagged.length > 0) {
    groups.push({ key: "tag:_none", label: "无标签", tasks: untagged });
  }

  return groups.length > 0 ? groups : [{ ...EMPTY_GROUP, tasks: [] }];
}
