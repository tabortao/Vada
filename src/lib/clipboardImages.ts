/**
 * 剪贴板图片提取（v2.36.0）
 *
 * 任务编辑对话框支持 `Ctrl+V` 直接粘贴截图 / 复制的图片作为任务附件：
 * - 从 `ClipboardEvent.clipboardData.items` 中挑出文件类型为 `image/*` 的条目
 * - 同时兼容「复制图片文件」与「复制截图位图」两种来源
 *
 * 这里只做纯函数提取，落盘与命名由后端 `attachment_upload_bytes` 负责
 * （后端按 `image_<时间戳>.<ext>` 命名，避免同名覆盖）。
 */

/** 剪贴板条目最小接口（便于单测伪造，避免依赖真实 DataTransferItem） */
export interface ClipboardItemLike {
  /** "file" / "string" */
  kind: string;
  /** MIME 类型，如 image/png */
  type: string;
  /** 取回底层 File（非 file 条目返回 null） */
  getAsFile: () => File | null;
}

/**
 * 从剪贴板条目里提取图片文件
 *
 * 规则：
 * - 只要 `kind === "file"` 且 `type` 以 `image/` 开头
 * - `getAsFile()` 返回 null 的条目（部分浏览器对非文件条目）直接忽略
 * - 保持原始顺序，便于按粘贴顺序落盘
 */
export function collectClipboardImages(
  items: ArrayLike<ClipboardItemLike> | null | undefined,
): File[] {
  if (!items) return [];
  const files: File[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || item.kind !== "file" || !item.type.startsWith("image/")) continue;
    const file = item.getAsFile();
    if (file) files.push(file);
  }
  return files;
}

/**
 * 推断粘贴图片的文件名（仅用于让后端识别扩展名）
 *
 * - 位图截图（`File.name` 为空）按 MIME 兜底：`image/jpeg` → `image.jpg`
 * - 其它未知类型回退 `image.png`
 */
export function clipboardImageFileName(file: File): string {
  const name = file.name?.trim();
  if (name) return name;
  const subtype = file.type.split("/")[1]?.toLowerCase() ?? "";
  const ext = subtype === "jpeg" ? "jpg" : subtype || "png";
  return `image.${ext}`;
}
