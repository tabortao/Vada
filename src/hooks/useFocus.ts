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
    refetchInterval: 30_000, // 30s 自动刷新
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
