import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { Tag, TagInput } from "@/types/tag";

export function useTags() {
  return useQuery({
    queryKey: ["tags"],
    queryFn: () => call<Tag[]>("tag_list"),
  });
}

export function useCreateTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TagInput) => call<Tag>("tag_create", { input }),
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
