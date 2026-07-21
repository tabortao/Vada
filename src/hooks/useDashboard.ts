import { useQuery } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { DashboardStats } from "@/types/dashboard";

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: () => call<DashboardStats>("dashboard_stats"),
    // v2.10.0（T-2043）：与 useProjects / useTasks 保持一致的 5s 轮询策略
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
  });
}
