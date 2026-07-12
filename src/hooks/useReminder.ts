import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { TaskReminder, ReminderInput, ReminderSnoozeInput } from "@/types/reminder";

/**
 * 查询提醒
 *
 * @param taskId 任务 ID
 * @param subTaskId 子任务 ID（可选，传入时查询子任务提醒，否则查询任务级提醒）
 */
export function useReminder(taskId: string | undefined, subTaskId?: string) {
  return useQuery({
    queryKey: ["reminder", taskId, subTaskId ?? null],
    queryFn: () =>
      call<TaskReminder | null>("reminder_get", {
        taskId: taskId!,
        subTaskId: subTaskId ?? null,
      }),
    enabled: !!taskId,
  });
}

/**
 * 设置/更新提醒
 */
export function useSetReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReminderInput) => call<TaskReminder>("reminder_set", { input }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["reminder", vars.task_id] });
    },
  });
}

/**
 * 删除提醒
 *
 * @param taskId 任务 ID
 * @param subTaskId 子任务 ID（可选）
 */
export function useRemoveReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      subTaskId,
    }: {
      taskId: string;
      subTaskId?: string;
    }) =>
      call<void>("reminder_remove", {
        taskId,
        subTaskId: subTaskId ?? null,
      }),
    onSuccess: (_, { taskId }) => {
      qc.invalidateQueries({ queryKey: ["reminder", taskId] });
    },
  });
}

/**
 * 稍后提醒
 */
export function useSnoozeReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReminderSnoozeInput) =>
      call<TaskReminder>("reminder_snooze", { input }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["reminder", vars.task_id] });
    },
  });
}