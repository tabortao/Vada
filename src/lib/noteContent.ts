/**
 * 备注内容解析 / 序列化工具（v1.9.0）
 *
 * 备注的 content 字段存储 JSON：`{"text":"文字","images":["att_id1",...]}`
 * 兼容旧的纯文本 content（解析失败时回退为 `{text: content, images: []}`）
 *
 * 这样备注和图片的关联关系存在 content 中，无需给 attachments 表加 note_id 字段
 */

/** 备注内容结构 */
export interface NoteContent {
  text: string;
  /** 关联的附件 ID 列表（attachment.id） */
  images: string[];
}

/**
 * 解析备注 content 字段
 *
 * - 新格式（JSON）：`{"text":"文字","images":["id1"]}`
 * - 旧格式（纯文本）：直接当作 text 返回，images 为空
 */
export function parseNoteContent(content: string): NoteContent {
  if (!content) return { text: "", images: [] };
  try {
    const parsed = JSON.parse(content);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.text === "string" &&
      Array.isArray(parsed.images)
    ) {
      return {
        text: parsed.text,
        images: parsed.images.filter((i: unknown) => typeof i === "string"),
      };
    }
  } catch {
    // 旧数据：纯文本
  }
  return { text: content, images: [] };
}

/** 序列化备注内容为 JSON 字符串 */
export function serializeNoteContent(text: string, images: string[]): string {
  return JSON.stringify({ text, images });
}
