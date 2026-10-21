/** Markdown 插入工具测试（v2.29.0） */

import { describe, it, expect } from "vitest";
import { insertSnippet, prefixLine, wrapSelection } from "../docEditor";

describe("wrapSelection", () => {
  it("包裹选中文字并把光标放到包裹内容之后", () => {
    const result = wrapSelection("hello world", 6, 11, "**", "**");
    expect(result.text).toBe("hello **world**");
    expect(result.cursor).toBe(13);
  });

  it("无选区时插入占位文字", () => {
    const result = wrapSelection("ab", 1, 1, "**", "**", "加粗");
    expect(result.text).toBe("a**加粗**b");
    expect(result.cursor).toBe(5);
  });
});

describe("prefixLine", () => {
  it("在当前行首插入前缀", () => {
    const result = prefixLine("第一行\n第二行", 6, "## ");
    expect(result.text).toBe("第一行\n## 第二行");
    expect(result.cursor).toBe(9);
  });

  it("在首行开头的行首插入", () => {
    const result = prefixLine("正文", 0, "- ");
    expect(result.text).toBe("- 正文");
    expect(result.cursor).toBe(2);
  });
});

describe("insertSnippet", () => {
  it("在光标处插入表格模板", () => {
    const snippet = "\n| 项目 | 说明 |\n| --- | --- |\n|  |  |\n";
    const result = insertSnippet("abc", 3, snippet);
    expect(result.text).toBe(`abc${snippet}`);
    expect(result.cursor).toBe(3 + snippet.length);
  });
});
