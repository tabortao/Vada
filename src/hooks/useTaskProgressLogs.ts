/**
 * 任务进展记录 hooks（v2.30.7）
 *
 * - `useTaskProgressLogs(taskId)`：活动时间线列表（后端按 created_at 新 → 旧）
 * - `useCreateTaskProgressLog`：记录一条进展
 * - `useUpdateTaskProgressLog`：编辑进展内容
 * - `useDeleteTaskProgressLog`：删除进展
 *
 * 所有 mutation 成功后失效 `["task-progress-logs", taskId]` 缓存。
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { TaskProgressLog, TaskProgressLogInput } from "@/types/taskProgressLog";

/** 任务进展列表（新 → 旧） */
export function useTaskProgressLogs(taskId: string | undefined) {
  return useQuery({
    queryKey: ["task-progress-logs", taskId],
    queryFn: () => call<TaskProgressLog[]>("task_progress_log_list", { taskId: taskId! }),
    enabled: !!taskId,
  });
}

/** 记录一条进展 */
export function useCreateTaskProgressLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskProgressLogInput) =>
      call<TaskProgressLog>("task_progress_log_create", { input }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["task-progress-logs", data.task_id] });
    },
  });
}

/** 编辑进展内容 */
export function useUpdateTaskProgressLog(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      call<TaskProgressLog>("task_progress_log_update", { id, input: { content } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["task-progress-logs", taskId] });
    },
  });
}

/** 删除进展 */
export function useDeleteTaskProgressLog(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("task_progress_log_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["task-progress-logs", taskId] });
    },
  });
}
