import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { AiProcessInput, AiProcessResult, Task, TaskFilter, TaskInput, TaskReorderItem, TaskUpdate, TaskViewCounts } from "@/types/task";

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
    // v2.30.8：轮询间隔 5s → 15s（应用内变更已由 mutation 主动失效/事件驱动，
    // 轮询仅作为 CLI/API 外部写入的兜底，降低全表拉取频率）
    refetchInterval: 15_000,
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
      // v2.16.0 T-3064：失效侧边栏 5 视图数量
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      // v2.18.2：失效标签树（task_count 含标签聚合，新建任务可能带 tag_ids）
      qc.invalidateQueries({ queryKey: ["tags"] });
    },
  });
}

/**
 * v2.33.0：AI 智能解析创建任务
 *
 * - 调后端 `quick_add_ai_process`：立即创建任务（原文占位）+ 后台 AI 解析项目 / 时间 / 提醒
 * - 后台更新完成后后端会 emit `task:updated`，App.tsx 统一失效缓存
 * - 这里也在 onSuccess 主动失效一次，保证任务台立即看到新任务
 */
export function useAiProcessTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AiProcessInput) =>
      call<AiProcessResult>("quick_add_ai_process", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      qc.invalidateQueries({ queryKey: ["tags"] });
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
      // v2.16.0 T-3064：失效侧边栏 5 视图数量
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      // v2.18.2：失效标签树（编辑任务标签 / 状态变化都会影响 task_count）
      qc.invalidateQueries({ queryKey: ["tags"] });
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
      // v2.16.0 T-3064：失效侧边栏 5 视图数量
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      // v2.18.2：失效标签树（完成/重开影响 active 类，进而影响 task_count）
      qc.invalidateQueries({ queryKey: ["tags"] });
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
      // v2.16.0 T-3064：失效侧边栏 5 视图数量
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      // v2.18.2：失效标签树（软删除影响 active 计数）
      qc.invalidateQueries({ queryKey: ["tags"] });
    },
  });
}

/**
 * v2.18.0：永久删除任务（不可逆，从数据库物理删除）
 *
 * - 用于垃圾桶视图的"永久删除"按钮
 * - 区别于 `useDeleteTask`（软删除，进垃圾桶可恢复）
 * - 调用方应在调用前弹确认对话框
 */
export function usePurgeTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("task_purge", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      // v2.18.0：失效侧边栏视图数量（trashed 计数会减少）
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      // v2.18.2：失效标签树（永久删除影响 active 计数）
      qc.invalidateQueries({ queryKey: ["tags"] });
    },
  });
}

/**
 * v2.18.0：恢复软删除任务（从垃圾桶还原到正常视图）
 *
 * - 清空 `deleted_at`，任务回到原视图
 * - 返回恢复后的最新任务 DTO
 */
export function useRestoreTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<Task>("task_restore", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      // v2.18.0：失效侧边栏视图数量（trashed -1，原视图 +1）
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      // v2.18.2：失效标签树（恢复任务影响 active 计数）
      qc.invalidateQueries({ queryKey: ["tags"] });
    },
  });
}

/**
 * v2.18.0：清空垃圾桶（永久删除所有软删除任务）
 *
 * - 用于垃圾桶视图的"清空垃圾桶"按钮
 * - 返回实际删除的任务数
 * - 调用方应在调用前弹确认对话框
 */
export function usePurgeAll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call<number>("task_purge_all"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      // v2.18.0：失效侧边栏视图数量（trashed 归零）
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      // v2.18.2：失效标签树（清空垃圾桶影响 active 计数）
      qc.invalidateQueries({ queryKey: ["tags"] });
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
      // v2.16.0 T-3064：失效侧边栏 5 视图数量
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
    },
  });
}

/**
 * v2.16.0 T-3064：侧边栏 5 视图任务数量
 *
 * - 调用后端 `task_count_by_view`（IPC）/ `GET /api/v1/tasks/counts`（RESTful）
 * - 5 个视图数量一次返回，避免 5 次 N+1 轮询
 * - 与 useTasks 同属轮询兜底（v2.30.8：30s；创建/更新任务后立即失效）
 */
export function useTaskCounts(extra: ExtraOptions = {}) {
  return useQuery({
    queryKey: ["task", "counts"],
    queryFn: () => call<TaskViewCounts>("task_count_by_view", {}),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    ...extra,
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
      // v2.16.0 T-3064：失效侧边栏 5 视图数量
      qc.invalidateQueries({ queryKey: ["task", "counts"] });
      // v2.18.2：失效标签树（状态切换影响 active 类，进而影响 task_count）
      qc.invalidateQueries({ queryKey: ["tags"] });
    },
  });
}

/**
 * v2.20.0：批量重排任务（拖拽排序）
 *
 * - 前端拖拽后用 `computeTaskReorderItems` 计算整体重排序列
 * - 调用 IPC `task_reorder`（事务内逐条 UPDATE sort_order）
 * - onSuccess 失效 `["tasks"]` 让列表重新拉取（按新 sort_order 排序）
 * - 不需要失效 `["task", "counts"]` / `["tags"]`（sort_order 不影响计数/标签）
 */
export function useReorderTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: TaskReorderItem[]) =>
      call<void>("task_reorder", { items }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}
