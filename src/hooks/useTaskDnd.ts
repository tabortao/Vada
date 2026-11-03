/**
 * 任务拖拽排序 hook（v2.20.0 → v2.28.5 支持 desc 方向）
 *
 * 用户原话："学习滴答清单，任务需要支持拖拽排序"
 *
 * 设计：
 * - 封装 @dnd-kit 的 sensors + handleDragEnd 逻辑，减少 Tasks.tsx 负担
 * - `handleDragEnd(event, tasks)` 接收当前 group 的 tasks 数组（用于计算 oldIndex/newIndex）
 * - 拖拽时若当前 sortKey !== "manual"，自动切换到 manual（onSwitchToManual 回调）
 * - 调用 `computeTaskReorderItems` 计算整体重排序列 + `useReorderTasks` 持久化
 *
 * v2.28.5：新增 `getSortOrder` 回调，让 computeTaskReorderItems 按当前排序方向
 * 分配 sort_order（asc: 0,1,2,...；desc: n-1,n-2,...,0），保证 desc 模式下
 * 拖到顶部的任务仍排最前。
 *
 * 调用方：`Tasks.tsx` 的 `groups.map` 内部（每个 project group 一个独立 DndContext）；
 *         v2.30.7 时间轴视图（`TimelineView.tsx` 用当前页行注册，重排作用于整个筛选结果）
 *
 * 依赖：
 * - @dnd-kit/core 的 PointerSensor（distance: 5 避免误触点击）
 * - useReorderTasks hook（IPC task_reorder）
 * - computeTaskReorderItems 纯函数（计算新 sort_order 序列）
 */

import {
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useReorderTasks } from "@/hooks/useTasks";
import { computeTaskReorderItems } from "@/lib/taskReorder";
import type { SortOrder } from "@/lib/sort";

/**
 * 任务拖拽排序 hook
 *
 * @param onSwitchToManual 拖拽时自动切换到 manual 排序的回调（可选）
 *   - 调用方应传 `() => setSortKey("manual")`
 *   - 若当前已是 manual 模式，调用方可以自行判断是否需要调用
 * @param getSortOrder 获取当前排序方向的回调（可选，v2.28.5）
 *   - 调用方应传 `() => sortOrder`
 *   - 用于 computeTaskReorderItems 按方向分配 sort_order
 *   - 不传时默认按 asc 分配（向后兼容旧调用方）
 * @returns `{ sensors, handleDragEnd }`
 *   - `sensors`：传给 DndContext 的 sensors
 *   - `handleDragEnd(event, tasks)`：传给 DndContext 的 onDragEnd，tasks 是当前 group 的任务数组
 */
export function useTaskDnd(
  onSwitchToManual?: () => void,
  getSortOrder?: () => SortOrder,
) {
  const reorderTasks = useReorderTasks();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const handleDragEnd = (event: DragEndEvent, tasks: { id: string }[]) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    // 自动切换到 manual 排序（拖拽后顺序由 sort_order 决定）
    onSwitchToManual?.();

    const oldIndex = tasks.findIndex((t) => t.id === active.id);
    const newIndex = tasks.findIndex((t) => t.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    // v2.28.5：按当前排序方向分配 sort_order，保证拖拽后渲染顺序 = 用户拖动顺序
    const order: SortOrder = getSortOrder?.() ?? "asc";
    const items = computeTaskReorderItems(oldIndex, newIndex, tasks, order);
    reorderTasks.mutate(items);
  };

  return { sensors, handleDragEnd };
}
