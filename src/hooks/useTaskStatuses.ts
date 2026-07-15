/**
 * 任务状态字典 hooks（T-1071，v2.6.20）
 *
 * - `useTaskStatuses()` - 拉取所有任务状态（按 sort_order 升序）
 * - `useTaskStatus(value)` - 按 value 取单个状态（用于 TaskItem / KanbanView 等）
 * - `useTaskStatusOptions()` - 返回 `{ value, label, color, kind, is_system }[]`（用于下拉）
 * - `useCreateTaskStatus` / `useUpdateTaskStatus` / `useDeleteTaskStatus` / `useReorderTaskStatuses`
 *
 * 兼容性：调用方若在数据未加载时拿到 status value，会用 fallback 常量
 * （lib/format.ts 里的 TASK_STATUS_LABELS / COLORS / ICONS）兜底，
 * 不阻塞首屏渲染。
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type {
  TaskStatus,
  TaskStatusInput,
  TaskStatusKind,
} from "@/types/taskStatus";

export function useTaskStatuses() {
  return useQuery({
    queryKey: ["task-statuses"],
    queryFn: () => call<TaskStatus[]>("task_status_list"),
    staleTime: 30_000,
  });
}

/** 按 value 取单个状态（无需 hooks 内部缓存，由 useTaskStatuses 缓存全表） */
export function useTaskStatus(value: string | null | undefined): TaskStatus | null {
  const { data } = useTaskStatuses();
  if (!value || !data) return null;
  return data.find((s) => s.value === value) ?? null;
}

export interface TaskStatusOption {
  value: string;
  label: string;
  color: string;
  kind: TaskStatusKind;
  icon: string | null;
  is_system: boolean;
  sort_order: number;
}

/** 下拉选项：扁平化为 `{ value, label, color, kind, icon, is_system, sort_order }` */
export function useTaskStatusOptions(): TaskStatusOption[] {
  const { data } = useTaskStatuses();
  if (!data) return [];
  return data
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((s) => ({
      value: s.value,
      label: s.label,
      color: s.color,
      kind: s.kind,
      icon: s.icon,
      is_system: s.is_system,
      sort_order: s.sort_order,
    }));
}

/** 把 TaskStatus[] 转成 Map<value, TaskStatus>（O(1) 查询） */
export function useTaskStatusMap(): Map<string, TaskStatus> {
  const { data } = useTaskStatuses();
  const map = new Map<string, TaskStatus>();
  if (data) {
    for (const s of data) map.set(s.value, s);
  }
  return map;
}

export function useCreateTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskStatusInput) =>
      call<TaskStatus>("task_status_create", { input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["task-statuses"] }),
  });
}

export function useUpdateTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: TaskStatusInput }) =>
      call<TaskStatus>("task_status_update", { id, input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["task-statuses"] }),
  });
}

export function useDeleteTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("task_status_delete", { id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["task-statuses"] }),
  });
}

export function useReorderTaskStatuses() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: { id: string; sort_order: number }[]) =>
      call<void>("task_status_reorder", {
        items: items.map((it) => [it.id, it.sort_order] as [string, number]),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["task-statuses"] }),
  });
}
