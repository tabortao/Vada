import { useQuery } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { DashboardStats } from "@/types/dashboard";

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: () => call<DashboardStats>("dashboard_stats"),
    // 工作台依赖 dashboard / task / project 事件主动失效，
    // 空闲轮询从 5s 放宽到 30s，避免每 5 秒重复执行多条聚合 SQL。
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
  });
}
