import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { call } from "@/lib/tauri";
import type {
  ProjectNote,
  ProjectNoteFilter,
  ProjectNoteInput,
} from "@/types/projectNote";

/** T-3025 / v2.11.12：hook 二次参数允许外部控制 enabled（如 GlobalSearch 按需加载） */
type ExtraOptions = { enabled?: boolean };

/** 列出项目备注 */
export function useProjectNoteList(
  filter: ProjectNoteFilter = {},
  extra: ExtraOptions = {},
) {
  return useQuery({
    queryKey: ["project-notes", "list", filter],
    queryFn: () => call<ProjectNote[]>("project_note_list", { filter }),
    ...extra,
  });
}

/** 按 ID 查询 */
export function useProjectNoteGet(id: string | undefined) {
  return useQuery({
    queryKey: ["project-notes", "get", id],
    queryFn: () => call<ProjectNote>("project_note_get", { id: id! }),
    enabled: !!id,
  });
}

/** 创建备注 */
export function useCreateProjectNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProjectNoteInput) =>
      call<ProjectNote>("project_note_create", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-notes"] });
    },
  });
}

/** 更新备注 */
export function useUpdateProjectNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProjectNoteInput }) =>
      call<ProjectNote>("project_note_update", { id, input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-notes"] });
    },
  });
}

/** 删除备注 */
export function useDeleteProjectNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("project_note_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-notes"] });
    },
  });
}
