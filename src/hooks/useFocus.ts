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
      qc.invalidateQueries({ queryKey: ["focus"] });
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
