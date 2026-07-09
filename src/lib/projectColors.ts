/**
 * 项目颜色调色板（v1.9.0）
 *
 * 用于日历视图 / 任务台日历 Tab 中按项目颜色区分任务。
 * 共 10 种预设颜色；用户在 ProjectFormDialog 中可任选其一或自定义（hex）。
 *
 * - DEFAULT：未设置颜色时的兜底色（灰）
 * - resolveProjectColor(project)：根据 project.color 返回 hex，无则 DEFAULT
 * - PALETTE：可选颜色列表（颜色选择器渲染用）
 */

/** 默认兜底色（项目未设置颜色时） */
export const DEFAULT_PROJECT_COLOR = "#94A3B8";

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
