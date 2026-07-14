/**
 * 项目颜色调色板（v1.9.0 / 收件箱色 v2.6.17）
 *
 * 用于日历视图 / 任务台日历 Tab 中按项目颜色区分任务。
 * 共 10 种预设颜色；用户在 ProjectFormDialog 中可任选其一或自定义（hex）。
 *
 * - DEFAULT：未设置颜色时的兜底色（灰）
 * - INBOX：收件箱任务的专属颜色（v2.6.17 新增）
 * - resolveProjectColor(project)：根据 project.color 返回 hex，无则 DEFAULT
 * - PALETTE：可选颜色列表（颜色选择器渲染用）
 */

/** 默认兜底色（项目未设置颜色时） */
export const DEFAULT_PROJECT_COLOR = "#94A3B8";

/**
 * 收件箱任务颜色（v2.6.17 新增）
 *
 * 用户需求：收件箱需要有自己的颜色（与项目色一样在日历/任务块上视觉区分），
 * 默认 `rgb(244, 238, 225)`（米白色，米色调，柔和不刺眼）。
 *
 * **使用场景**：
 * - KanbanView 卡片左下角项目色点（task.inbox=true 时显示此色）
 * - CalendarMonthView / WeekView / YearView / AgendaView 任务块背景与色条
 *   （task.project_id=null 且 task.inbox=true 时）
 * - TasksSecondaryPanel 左侧"收件箱"视图的图标背景（待办/本周等视图）
 *
 * **选择动机**：
 * - 与现有 10 色调色板（蓝紫 / 蓝 / 翠绿 / 橙黄 / 红 / 青 / 粉 / 黄棕 / 紫 / 灰）**视觉区分明显**——米白色是中性偏暖色
 * - **不抢眼**：日历/任务台主题色（蓝紫 `#5B5BD6`）下，米白色不与主色冲突
 * - **柔和**：10% 透明叠加后是浅米色，与"待处理"语义相符（"还没分到项目"）
 */
export const INBOX_COLOR = "rgb(244, 238, 225)";

/** 颜色调色板（10 色，覆盖蓝 / 紫 / 绿 / 橙 / 红 / 青 / 粉 / 黄 / 棕 / 灰） */
export const PROJECT_COLOR_PALETTE: string[] = [
  "#5B5BD6", // 蓝紫（主色）
  "#2563EB", // 蓝
  "#059669", // 翠绿
  "#F59E0B", // 橙黄
  "#DC2626", // 红
  "#0891B2", // 青
  "#DB2777", // 粉
  "#CA8A04", // 黄棕
  "#7C3AED", // 紫
  "#64748B", // 灰
];

/**
 * 解析项目颜色：有则用 project.color，无则用 DEFAULT
 *
 * @param color 项目的 color 字段（可能为 null / undefined / 空字符串）
 * @returns 有效的 hex 颜色字符串
 */
export function resolveProjectColor(color: string | null | undefined): string {
  if (!color) return DEFAULT_PROJECT_COLOR;
  // 简单校验：以 # 开头 + 长度 4 或 7
  if (color.startsWith("#") && (color.length === 4 || color.length === 7)) {
    return color;
  }
  return DEFAULT_PROJECT_COLOR;
}

/**
 * 根据项目 ID 生成稳定颜色（兜底：当项目无 color 字段时，按 ID 哈希选调色板）
 *
 * 用于「日历页面 / 任务台日历 Tab」中，未设置颜色的项目也能用稳定颜色显示。
 * 哈希算法：累加 char code，对调色板长度取模。
 */
export function colorFromProjectId(projectId: string | null | undefined): string {
  if (!projectId) return DEFAULT_PROJECT_COLOR;
  let hash = 0;
  for (let i = 0; i < projectId.length; i++) {
    hash = (hash * 31 + projectId.charCodeAt(i)) >>> 0;
  }
  return PROJECT_COLOR_PALETTE[hash % PROJECT_COLOR_PALETTE.length];
}

/**
 * 根据 project.color 返回有效 hex，否则按 project.id 兜底选调色板色
 */
export function getProjectDisplayColor(project: {
  id: string;
  color?: string | null;
} | null | undefined): string {
  if (!project) return DEFAULT_PROJECT_COLOR;
  if (project.color) {
    const resolved = resolveProjectColor(project.color);
    if (resolved !== DEFAULT_PROJECT_COLOR) return resolved;
  }
  return colorFromProjectId(project.id);
}

/**
 * 解析任务的"展示色"（v2.6.17 新增）
 *
 * 取代组件中大量重复的 `task.project_id ? projectColorMap.get(task.project_id) : undefined` 模式。
 *
 * **优先级**：
 * 1. `task.project_id` 存在 → 查 projectColorMap → 找到则用项目色
 * 2. `task.inbox === true`（收件箱任务）→ 用 `INBOX_COLOR`（米白色）
 * 3. 都没有 → 返回 `undefined`（调用方回退到默认 var(--muted) 灰色）
 *
 * @param task 任务
 * @param projectColorMap project.id → 颜色 的映射
 * @returns 有效色字符串；fallback undefined（表示"用默认灰色"）
 */
export function getTaskDisplayColor(
  task: { project_id: string | null; inbox: boolean },
  projectColorMap: Map<string, string>,
): string | undefined {
  if (task.project_id) {
    const c = projectColorMap.get(task.project_id);
    if (c) return c;
  }
  if (task.inbox) return INBOX_COLOR;
  return undefined;
}
