import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type {
  Attachment,
  AttachmentFilter,
  AttachmentUploadInput,
} from "@/types/attachment";

/** 上传附件 */
export function useUploadAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AttachmentUploadInput) =>
      call<Attachment>("attachment_upload", { input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attachments"] });
    },
  });
}

/** 删除附件 */
export function useDeleteAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("attachment_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attachments"] });
    },
  });
}

/** 列出附件 */
export function useAttachmentList(filter: AttachmentFilter = {}) {
  return useQuery({
    queryKey: ["attachments", "list", filter],
    queryFn: () => call<Attachment[]>("attachment_list", { filter }),
  });
}

/** 取附件的绝对路径（用于双击调用系统默认工具打开） */
export function useOpenAttachment() {
  return useMutation({
    mutationFn: (id: string) => call<string>("attachment_open", { id }),
  });
}
