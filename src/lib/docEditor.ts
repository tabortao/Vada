/** Markdown 编辑器插入工具（v2.29.0） */

export interface TextEdit {
  text: string;
  /** 插入后光标位置（单选区） */
  cursor: number;
}

/** 用包裹标记处理当前选区（无选区时插入占位文字） */
export function wrapSelection(
  text: string,
  start: number,
  end: number,
  before: string,
  after: string,
  placeholder = "",
): TextEdit {
  const selected = text.slice(start, end) || placeholder;
  const inserted = `${before}${selected}${after}`;
  return {
    text: text.slice(0, start) + inserted + text.slice(end),
    cursor: start + before.length + selected.length,
  };
}

/** 在当前行首插入前缀（标题 / 列表 / 引用） */
export function prefixLine(text: string, pos: number, prefix: string): TextEdit {
  const lineStart = text.lastIndexOf("\n", Math.max(0, pos - 1)) + 1;
  return {
    text: text.slice(0, lineStart) + prefix + text.slice(lineStart),
    cursor: pos + prefix.length,
  };
}

/** 在光标处插入片段 */
export function insertSnippet(text: string, pos: number, snippet: string): TextEdit {
  return {
    text: text.slice(0, pos) + snippet + text.slice(pos),
    cursor: pos + snippet.length,
  };
}
