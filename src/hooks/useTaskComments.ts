import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { TaskComment, TaskCommentInput } from "@/types/taskComment";

/** 任务评论列表（旧 → 新） */
export function useTaskComments(taskId: string | undefined) {
  return useQuery({
    queryKey: ["task-comments", taskId],
    queryFn: () => call<TaskComment[]>("task_comment_list", { taskId: taskId! }),
    enabled: !!taskId,
  });
}

/** 新建任务评论 */
export function useCreateTaskComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskCommentInput) =>
      call<TaskComment>("task_comment_create", { input }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["task-comments", data.task_id] });
    },
  });
}

/**
 * 删除任务评论
 *
 * 需要传入 taskId 用于失效对应任务的评论缓存。
 */
export function useDeleteTaskComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; taskId: string }) =>
      call<void>("task_comment_delete", { id }),
    onSuccess: (_, { taskId }) => {
      qc.invalidateQueries({ queryKey: ["task-comments", taskId] });
    },
  });
}
