import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { TaskReminder, ReminderInput, ReminderSnoozeInput } from "@/types/reminder";

/**
 * 查询任务的提醒
 */
export function useReminder(taskId: string | undefined) {
  return useQuery({
    queryKey: ["reminder", taskId],
    queryFn: () => call<TaskReminder | null>("reminder_get", { taskId: taskId! }),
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
 */
export function useRemoveReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => call<void>("reminder_remove", { taskId }),
    onSuccess: (_, taskId) => {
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