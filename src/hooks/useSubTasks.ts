import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { SubTask, SubTaskInput, SubTaskUpdate } from "@/types/sub_task";

/**
 * 查询任务的所有子任务
 */
export function useSubTasks(taskId: string | undefined) {
  return useQuery({
    queryKey: ["sub_tasks", taskId],
    queryFn: () => call<SubTask[]>("sub_task_list", { taskId: taskId! }),
    enabled: !!taskId,
  });
}

/**
 * 创建子任务
 */
export function useCreateSubTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SubTaskInput) => call<SubTask>("sub_task_create", { input }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["sub_tasks", data.task_id] });
    },
  });
}

/**
 * 删除子任务
 *
 * 需要传入 task_id 用于 invalidate 缓存。
 */
export function useDeleteSubTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, taskId }: { id: string; taskId: string }) =>
      call<void>("sub_task_delete", { id }),
    onSuccess: (_, { taskId }) => {
      qc.invalidateQueries({ queryKey: ["sub_tasks", taskId] });
    },
  });
}

/**
 * 切换子任务完成状态
 */
export function useToggleSubTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<SubTask>("sub_task_toggle_complete", { id }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["sub_tasks", data.task_id] });
    },
  });
}

/**
 * 更新子任务
 */
export function useUpdateSubTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: SubTaskUpdate }) =>
      call<SubTask>("sub_task_update", { id, input }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["sub_tasks", data.task_id] });
    },
  });
}