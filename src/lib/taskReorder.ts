/**
 * 任务拖拽重排纯函数（v2.20.0 → v2.28.5 支持 desc 方向）
 *
 * 用户原话："学习滴答清单，任务需要支持拖拽排序"
 *
 * 设计：
 * - `computeTaskReorderItems(oldIndex, newIndex, items, order)` 给定拖拽前后的索引与同组任务数组，
 *   返回 `TaskReorderItem[]`（id + 新 sort_order 序列）
 * - 整体重排为连续整数，避免浮点累积（每次拖拽后 sort_order 都是连续整数）
 * - 仅返回传入 items 的重排结果，调用方一次性传给 `task_reorder` IPC
 *
 * v2.28.5 排序方向兼容：
 * - `order="asc"`：第 0 项 sort_order=0，第 n-1 项 sort_order=n-1（数组顺序 = 升序渲染顺序）
 * - `order="desc"`：第 0 项 sort_order=n-1，第 n-1 项 sort_order=0（数组顺序 = 降序渲染顺序）
 * - 关键：拖拽后用户期望"拖到哪就显示在哪"，因此 sort_order 分配方向必须与渲染方向一致；
 *   否则 desc 模式下拖到顶部的任务 sort_order=0，降序渲染时反而排到最后。
 *
 * 调用方：`Tasks.tsx` 的 `handleDragEnd`（每个 project group 一个独立 DndContext）
 *
 * 边界处理：
 * - `oldIndex === newIndex` → 返回原序列（无变化，但 sort_order 仍重新分配）
 * - `oldIndex` 或 `newIndex` 越界 → 返回原序列（容错，避免崩溃）
 * - 单项数组 → 返回 `[{id, sort_order: 0}]`
 *
 * 与 `tagReorder.ts` 同模式（D-136 @dnd-kit 引入决策）
 */

import type { TaskReorderItem } from "@/types/task";
import type { SortOrder } from "@/lib/sort";

/**
 * 给定拖拽前后的索引与同组任务数组，返回新的 sort_order 序列
 *
 * @param oldIndex 拖拽起始索引
 * @param newIndex 拖拽目标索引
 * @param items 同组任务数组（仅用 id 字段）
 * @param order 排序方向（默认 "asc"）：asc 时第 0 项 sort_order=0；desc 时第 0 项 sort_order=n-1
 * @returns `TaskReorderItem[]` — 重新分配后的 sort_order 列表
 */
export function computeTaskReorderItems(
  oldIndex: number,
  newIndex: number,
  items: { id: string }[],
  order: SortOrder = "asc",
): TaskReorderItem[] {
  // 边界：空数组直接返回
  if (items.length === 0) return [];

  // 边界：索引越界 → 返回原序列（容错，避免崩溃）
  if (oldIndex < 0 || oldIndex >= items.length || newIndex < 0 || newIndex >= items.length) {
    return assignSortOrders(items, order);
  }

  // 边界：同位置 → 返回原序列
  if (oldIndex === newIndex) {
    return assignSortOrders(items, order);
  }

  // 重新排列：把 oldIndex 项移到 newIndex 位置
  const reordered: { id: string }[] = [...items];
  const [moved] = reordered.splice(oldIndex, 1);
  reordered.splice(newIndex, 0, moved);

  // 按排序方向分配 sort_order（asc: 0,1,2,...；desc: n-1,n-2,...,0）
  return assignSortOrders(reordered, order);
}

/**
 * 按排序方向给数组分配 sort_order
 *
 * @param items 待分配的数组（数组顺序 = 用户期望的渲染顺序）
 * @param order 排序方向
 * @returns `TaskReorderItem[]`
 *
 * - asc：第 i 项 → sort_order = i（数组顺序 = 升序渲染顺序）
 * - desc：第 i 项 → sort_order = n-1-i（数组顺序 = 降序渲染顺序）
 *
 * 这样无论 asc/desc，数组第 0 项在渲染时都排最前，符合"拖到哪就显示在哪"。
 */
function assignSortOrders(
  items: { id: string }[],
  order: SortOrder,
): TaskReorderItem[] {
  const n = items.length;
  return items.map((item, i) => ({
    id: item.id,
    sort_order: order === "asc" ? i : n - 1 - i,
  }));
}
