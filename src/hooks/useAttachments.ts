import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type {
  Attachment,
  AttachmentBytesInput,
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

/**
 * 上传二进制附件（v2.36.0：剪贴板粘贴图片）
 *
 * 与 `useUploadAttachment` 的差异：没有源文件路径，直接把内存字节传给后端，
 * 由后端按 `image_<时间戳>.<ext>` 命名落盘，避免同名截图互相覆盖。
 */
export function useUploadAttachmentBytes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AttachmentBytesInput) =>
      call<Attachment>("attachment_upload_bytes", { input }),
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

/** T-3025 / v2.11.12：hook 二次参数允许外部控制 enabled（如 GlobalSearch 按需加载） */
type ExtraOptions = { enabled?: boolean };

/** 列出附件 */
export function useAttachmentList(
  filter: AttachmentFilter = {},
  extra: ExtraOptions = {},
) {
  return useQuery({
    queryKey: ["attachments", "list", filter],
    queryFn: () => call<Attachment[]>("attachment_list", { filter }),
    ...extra,
  });
}

/** 取附件的绝对路径（用于双击调用系统默认工具打开） */
export function useOpenAttachment() {
  return useMutation({
    mutationFn: (id: string) => call<string>("attachment_open", { id }),
  });
}

/** 重命名附件（v1.8.0）：更新 DB.file_name + 物理文件名 */
export function useRenameAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, newName }: { id: string; newName: string }) =>
      call<Attachment>("attachment_rename", { id, newName }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attachments"] });
    },
  });
}

/** 在系统文件管理器中打开附件所在文件夹并选中文件（v2.2.8） */
export function useOpenAttachmentLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("attachment_open_location", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attachments"] });
    },
  });
}
