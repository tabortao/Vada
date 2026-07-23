import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { call } from "@/lib/tauri";
import type {
  Review,
  ReviewFilter,
  ReviewInput,
  ReviewStats,
} from "@/types/review";

/** T-3025 / v2.11.12：hook 二次参数允许外部控制 enabled（如 GlobalSearch 按需加载） */
type ExtraOptions = { enabled?: boolean };

/** 列出复盘（按 filter） */
export function useReviewList(
  filter: ReviewFilter = {},
  extra: ExtraOptions = {},
) {
  return useQuery({
    queryKey: ["reviews", "list", filter],
    queryFn: () => call<Review[]>("review_list", { filter }),
    ...extra,
  });
}

/** 按 ID 获取 */
export function useReviewGet(id: string | undefined) {
  return useQuery({
    queryKey: ["reviews", "get", id],
    queryFn: () => call<Review>("review_get", { id: id! }),
    enabled: !!id,
  });
}

/** 按 (review_type, period_key) 获取 */
export function useReviewByPeriod(
  reviewType: string | undefined,
  periodKey: string | undefined,
) {
  return useQuery({
    queryKey: ["reviews", "by_period", reviewType, periodKey],
    queryFn: () =>
      call<Review | null>("review_get_by_period", {
        reviewType: reviewType!,
        periodKey: periodKey!,
      }),
    enabled: !!reviewType && !!periodKey,
  });
}

/** 周期内自动统计 */
export function useReviewAggregate(
  periodStart: string | undefined,
  periodEnd: string | undefined,
) {
  return useQuery({
    queryKey: ["reviews", "aggregate", periodStart, periodEnd],
    queryFn: () =>
      call<ReviewStats>("review_aggregate", {
        periodStart: periodStart!,
        periodEnd: periodEnd!,
      }),
    enabled: !!periodStart && !!periodEnd,
  });
}

/** 幂等 upsert（按 period_key） */
export function useUpsertReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewInput) =>
      call<Review>("review_upsert", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reviews"] });
    },
  });
}

/** 按 ID 更新 */
export function useUpdateReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ReviewInput }) =>
      call<Review>("review_update", { id, input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reviews"] });
    },
  });
}

/** 删除 */
export function useDeleteReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("review_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reviews"] });
    },
  });
}
