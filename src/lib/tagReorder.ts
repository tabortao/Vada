/**
 * 标签拖拽重排纯函数（v2.20.0）
 *
 * 用户原话："侧边栏标签需要支持拖拽排序"
 *
 * 设计：
 * - `computeTagReorderItems(oldIndex, newIndex, items)` 给定拖拽前后的索引与同层级标签数组，
 *   返回 `TagReorderItem[]`（id + 新 sort_order 序列 0,1,2,...）
 * - 整体重排为 0,1,2,... 避免浮点累积（每次拖拽后 sort_order 都是连续整数）
 * - 仅返回传入 items 的重排结果，调用方一次性传给 `tag_reorder` IPC
 *
 * 调用方：`TasksSecondaryPanel.tsx` 的 `handleRootDragEnd` / 子标签 `handleChildDragEnd`
 *
 * 边界处理：
 * - `oldIndex === newIndex` → 返回原序列 0,1,2,...（无变化，但 sort_order 仍重新分配）
 * - `oldIndex` 或 `newIndex` 越界 → 返回原序列（容错，避免崩溃）
 * - 单项数组 → 返回 `[{id, sort_order: 0}]`
 */

import type { TagReorderItem } from "@/types/tag";

/**
 * 给定拖拽前后的索引与同层级标签数组，返回新的 sort_order 序列
 *
 * @param oldIndex 拖拽起始索引
 * @param newIndex 拖拽目标索引
 * @param items 同层级标签数组（仅用 id 字段）
 * @returns `TagReorderItem[]` — 重新分配后的 sort_order 列表
 */
export function computeTagReorderItems(
  oldIndex: number,
  newIndex: number,
  items: { id: string }[],
): TagReorderItem[] {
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
