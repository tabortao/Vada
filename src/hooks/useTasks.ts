import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { Task, TaskFilter, TaskInput, TaskUpdate } from "@/types/task";

/** T-3025 / v2.11.12：hook 二次参数允许外部控制 enabled（如 GlobalSearch 按需加载） */
type ExtraOptions = { enabled?: boolean };

export function useTasks(
  filter: TaskFilter = {},
  extra: ExtraOptions = {},
) {
  return useQuery({
    queryKey: ["tasks", filter],
    queryFn: () => call<Task[]>("task_list", { filter }),
    // v2.10.0（T-2043）：CLI 创建/修改任务后主程序需要近实时刷新
    // 与 useProjects 保持一致的轮询策略（5s/仅前台/窗口焦点）
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    ...extra,
  });
}

export function useTask(id: string | undefined) {
  return useQuery({
    queryKey: ["task", id],
    queryFn: () => call<Task>("task_get", { id: id! }),
    enabled: !!id,
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskInput) => call<Task>("task_create", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: TaskUpdate }) =>
      call<Task>("task_update", { id, input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useCompleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, complete }: { id: string; complete: boolean }) =>
      complete
        ? call<Task>("task_complete", { id })
        : call<Task>("task_reopen", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("task_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useMoveTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, projectId }: { id: string; projectId: string | null }) =>
      call<Task>("task_move", { id, projectId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

/** 设置任务状态（todo / doing / done / cancelled）
 * 用于下拉选择 / 看板拖拽状态切换
 */
export function useSetTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      call<Task>("task_set_status", { id, status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}
