/**
 * 项目拖拽重排纯函数（v2.25.0）
 *
 * 用户原话："项目侧边栏及右侧的项目，需要可以拖动排序"
 *
 * 设计：
 * - `computeProjectReorderItems(oldIndex, newIndex, items)` 给定拖拽前后的索引与项目数组，
 *   返回 `ProjectReorderItem[]`（id + 新 sort_order 序列 0,1,2,...）
 * - 整体重排为 0,1,2,... 避免浮点累积（每次拖拽后 sort_order 都是连续整数）
 * - 仅返回传入 items 的重排结果，调用方一次性传给 `project_reorder` IPC
 *
 * 调用方：
 * - `ProjectsSecondaryPanel.tsx`（侧边栏）的 `handleDragEnd`
 * - `Projects.tsx`（项目页卡片）的 `handleDragEnd`
 *
 * 边界处理：
 * - `oldIndex === newIndex` → 返回原序列 0,1,2,...（无变化，但 sort_order 仍重新分配）
 * - `oldIndex` 或 `newIndex` 越界 → 返回原序列（容错，避免崩溃）
 * - 单项数组 → 返回 `[{id, sort_order: 0}]`
 *
 * 与 `taskReorder.ts` / `tagReorder.ts` 同模式（D-136 @dnd-kit 引入决策）
 */

import type { ProjectReorderItem } from "@/types/project";

/**
 * 给定拖拽前后的索引与项目数组，返回新的 sort_order 序列
 *
 * @param oldIndex 拖拽起始索引
 * @param newIndex 拖拽目标索引
 * @param items 项目数组（仅用 id 字段；可传整个 Project 数组或最小子集）
 * @returns `ProjectReorderItem[]` — 重新分配后的 sort_order 列表
 */
export function computeProjectReorderItems(
  oldIndex: number,
  newIndex: number,
  items: { id: string }[],
): ProjectReorderItem[] {
  // 边界：空数组直接返回
  if (items.length === 0) return [];

  // 边界：索引越界 → 返回原序列（容错，避免崩溃）
  if (oldIndex < 0 || oldIndex >= items.length || newIndex < 0 || newIndex >= items.length) {
    return items.map((item, i) => ({ id: item.id, sort_order: i }));
  }

  // 边界：同位置 → 返回原序列
  if (oldIndex === newIndex) {
    return items.map((item, i) => ({ id: item.id, sort_order: i }));
  }

  // 重新排列：把 oldIndex 项移到 newIndex 位置
  const reordered: { id: string }[] = [...items];
  const [moved] = reordered.splice(oldIndex, 1);
  reordered.splice(newIndex, 0, moved);

  // 整体重新分配 sort_order = 0,1,2,...
  return reordered.map((item, i) => ({ id: item.id, sort_order: i }));
}
