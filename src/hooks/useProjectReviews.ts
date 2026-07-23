import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { call } from "@/lib/tauri";
import type {
  ProjectReview,
  ProjectReviewFilter,
  ProjectReviewInput,
} from "@/types/projectReview";

/** T-3025 / v2.11.12：hook 二次参数允许外部控制 enabled（如 GlobalSearch 按需加载） */
type ExtraOptions = { enabled?: boolean };

/** 列出项目复盘 */
export function useProjectReviewList(
  filter: ProjectReviewFilter = {},
  extra: ExtraOptions = {},
) {
  return useQuery({
    queryKey: ["project-reviews", "list", filter],
    queryFn: () => call<ProjectReview[]>("project_review_list", { filter }),
    ...extra,
  });
}

/** 按 ID 查询 */
export function useProjectReviewGet(id: string | undefined) {
  return useQuery({
    queryKey: ["project-reviews", "get", id],
    queryFn: () => call<ProjectReview>("project_review_get", { id: id! }),
    enabled: !!id,
  });
}

/** 创建复盘 */
export function useCreateProjectReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProjectReviewInput) =>
      call<ProjectReview>("project_review_create", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-reviews"] });
    },
  });
}

/** 更新复盘 */
export function useUpdateProjectReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProjectReviewInput }) =>
      call<ProjectReview>("project_review_update", { id, input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-reviews"] });
    },
  });
}

/** 删除复盘 */
export function useDeleteProjectReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("project_review_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-reviews"] });
    },
  });
}
