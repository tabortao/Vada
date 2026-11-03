/**
 * 任务台视图类型（v2.30.7 从 ViewSwitcher 抽出，供设置页 / 路由共用）
 *
 * 取值与 `ViewSwitcher` 的 4 个选项、settings.task_default_view 完全对齐：
 * - `list`     列表
 * - `timeline` 时间轴（甘特）
 * - `kanban`   看板
 * - `project`  项目
 */

export type ViewMode = "list" | "timeline" | "kanban" | "project";

/** 合法的视图值（用于设置 / URL 参数等外部输入的守卫） */
export const VIEW_MODE_VALUES: readonly ViewMode[] = [
  "list",
  "timeline",
  "kanban",
  "project",
];

/** 类型守卫：任意字符串 / unknown 是否为合法 ViewMode */
export function isViewMode(value: unknown): value is ViewMode {
  return typeof value === "string" && (VIEW_MODE_VALUES as readonly string[]).includes(value);
}

/** 默认视图（列表），与后端 settings serde 默认值保持一致 */
export const DEFAULT_TASK_VIEW: ViewMode = "list";
