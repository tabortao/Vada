/**
 * 标签 hooks（v2.6.23 T-1076）
 *
 * - `useTags` — 全量列表（按后端排序：pinned DESC, sort_order ASC, name ASC）
 * - `useTagTree` — 树形结构（一级 + children）
 * - `useCreateTag` / `useUpdateTag` / `useDeleteTag` / `useReorderTags` / `useSetTagPinned`
 *
 * 所有 mutation 完成后失效 `["tags"]` query key，保证 list/tree 自动刷新。
 */

import { useQuery, useMutation, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { Tag, TagInput, TagReorderItem, TagUpdate } from "@/types/tag";
import { buildTagTree, type TagNode } from "@/lib/tags";

export function useTags() {
  return useQuery({
    queryKey: ["tags"],
    queryFn: () => call<Tag[]>("tag_list"),
  });
}

/** 树形结构（基于 useTags 自动构建） */
export function useTagTree(): UseQueryResult<TagNode[], Error> {
  const q = useTags();
  // 单独覆盖 data 字段，避免 `as typeof q & ...` 在 spread 下的类型漂移
  return {
    ...q,
    data: q.data ? buildTagTree(q.data) : undefined,
  } as UseQueryResult<TagNode[], Error>;
}

export function useCreateTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TagInput) => call<Tag>("tag_create", { input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tags"] }),
  });
}

export function useUpdateTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: TagUpdate }) =>
      call<Tag>("tag_update", { id, input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tags"] }),
  });
}

export function useDeleteTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("tag_delete", { id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tags"] }),
  });
}

export function useReorderTags() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: TagReorderItem[]) =>
      call<void>("tag_reorder", { items }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tags"] }),
  });
}

export function useSetTagPinned() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) =>
      call<Tag>("tag_set_pinned", { id, pinned }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tags"] }),
  });
}
