import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type {
  OverduePayments,
  PaymentFilter,
  PaymentNode,
  PaymentNodeInput,
  PaymentReceiveInput,
  PaymentSummary,
} from "@/types/payment";

/** 创建收款节点 */
export function useCreatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentNodeInput) =>
      call<PaymentNode>("payment_create", { input }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["payments"] });
      qc.invalidateQueries({ queryKey: ["payments", "summary", vars.project_id] });
    },
  });
}

/** 更新收款节点 */
export function useUpdatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PaymentNodeInput }) =>
      call<PaymentNode>("payment_update", { id, input }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["payments"] });
      qc.invalidateQueries({ queryKey: ["payments", "summary", vars.input.project_id] });
    },
  });
}

/** 标记已收 */
export function useMarkReceived() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentReceiveInput) =>
      call<PaymentNode>("payment_mark_received", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payments"] });
    },
  });
}

/** 删除收款节点 */
export function useDeletePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("payment_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payments"] });
    },
  });
}

/** 列出节点 */
export function usePaymentList(filter: PaymentFilter = {}) {
  return useQuery({
    queryKey: ["payments", "list", filter],
    queryFn: () => call<PaymentNode[]>("payment_list", { filter }),
  });
}

/** 项目收款汇总 */
export function usePaymentSummary(projectId: string | undefined) {
  return useQuery({
    queryKey: ["payments", "summary", projectId],
    queryFn: () => call<PaymentSummary>("payment_summary", { projectId: projectId! }),
    enabled: !!projectId,
  });
}

/** 跨项目逾期收款提醒 */
export function useOverduePayments(limit = 10) {
  return useQuery({
    queryKey: ["payments", "overdue", limit],
    queryFn: () => call<OverduePayments>("payment_overdue", { limit }),
    refetchInterval: 60_000, // 60s 刷新
  });
}
