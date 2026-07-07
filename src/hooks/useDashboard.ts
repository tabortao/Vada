import { useQuery } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { DashboardStats } from "@/types/dashboard";

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: () => call<DashboardStats>("dashboard_stats"),
    refetchOnWindowFocus: true,
  });
}
