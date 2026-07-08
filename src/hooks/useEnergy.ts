import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type {
  EnergyFilter,
  EnergyRecord,
  EnergyRecordInput,
  EnergyStats,
} from "@/types/energy";

/** 创建能量记录 */
export function useCreateEnergy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: EnergyRecordInput) =>
      call<EnergyRecord>("energy_create", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["energy"] });
    },
  });
}

/** 删除能量记录 */
export function useDeleteEnergy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("energy_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["energy"] });
    },
  });
}

/** 列出能量记录 */
export function useEnergyList(filter: EnergyFilter = {}) {
  return useQuery({
    queryKey: ["energy", "list", filter],
    queryFn: () => call<EnergyRecord[]>("energy_list", { filter }),
  });
}

/** 能量统计 */
export function useEnergyStats() {
  return useQuery({
    queryKey: ["energy", "stats"],
    queryFn: () => call<EnergyStats>("energy_stats"),
    refetchInterval: 60_000, // 60s 自动刷新
  });
}
