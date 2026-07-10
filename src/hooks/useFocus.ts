import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { FocusFilter, FocusSession, FocusStartInput, FocusStats, FocusStopInput } from "@/types/focus";

/** 列出专注记录 */
export function useFocusList(filter: FocusFilter = {}) {
  return useQuery({
    queryKey: ["focus", "list", filter],
    queryFn: () => call<FocusSession[]>("focus_list", { filter }),
  });
}

/**
 * 查询某个任务的全部专注时间线（用于任务详情 Tab 展示）。
 * queryKey 仅依赖 taskId 字符串，避免 filter 对象引用变化导致的重复请求。
 */
export function useTaskTimeline(taskId: string | undefined) {
  return useQuery({
    queryKey: ["focus", "timeline", taskId ?? ""],
    queryFn: () =>
      call<FocusSession[]>("focus_list", {
        filter: { task_id: taskId ?? null, limit: 100 },
      }),
    // 仅在 taskId 非空时启用；停止搜索中的 query 不被主动重拉
    enabled: !!taskId,
  });
}

/** 专注统计（含当前运行中 session） */
export function useFocusStats() {
  return useQuery({
    queryKey: ["focus", "stats"],
    queryFn: () => call<FocusStats>("focus_stats"),
    // 5s 自动刷新：保证暂停/恢复后悬浮球状态较快同步
    refetchInterval: 5_000,
  });
}

/** 开始专注 */
export function useStartFocus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: FocusStartInput) => call<FocusSession>("focus_start", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["focus"] });
    },
  });
}

/** 结束专注 */
export function useStopFocus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: FocusStopInput) => call<FocusSession>("focus_stop", { input }),
    onSuccess: () => {
      // 失效专注相关缓存
      qc.invalidateQueries({ queryKey: ["focus"] });
      // v2.2.8：同时失效任务与面板缓存，确保「任务花费时间」(focus_stop 已写入
      // tasks.actual_minutes) 在详情面板立即可见，避免显示旧值 0。
      qc.invalidateQueries({ queryKey: ["task"] });
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

/** 暂停专注（v1.5.0：悬浮球单击触发） */
export function usePauseFocus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<FocusSession>("focus_pause", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["focus"] });
    },
  });
}

/** 恢复专注（v1.5.0：悬浮球单击后再次单击触发） */
export function useResumeFocus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<FocusSession>("focus_resume", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["focus"] });
    },
  });
}
