/**
 * noteContent.ts 纯函数测试
 *
 * 覆盖：
 * - parseNoteContent：JSON 格式 / 旧纯文本 / 空字符串 / 无效 JSON
 * - serializeNoteContent：序列化 + 往返一致性
 * - parseNoteContent(serializeNoteContent(...)) 往返一致
 */
import { describe, it, expect } from "vitest";
import {
  parseNoteContent,
  serializeNoteContent,
} from "@/lib/noteContent";

describe("parseNoteContent", () => {
  it("解析 JSON 格式（text + images）", () => {
    const content = '{"text":"备注文字","images":["a1","a2"]}';
    const result = parseNoteContent(content);
    expect(result.text).toBe("备注文字");
    expect(result.images).toEqual(["a1", "a2"]);
  });

  it("解析旧纯文本格式（回退为 text）", () => {
    const result = parseNoteContent("这是一条旧备注");
    expect(result.text).toBe("这是一条旧备注");
    expect(result.images).toEqual([]);
  });

  it("空字符串返回空结构", () => {
    const result = parseNoteContent("");
    expect(result.text).toBe("");
    expect(result.images).toEqual([]);
  });

  it("无效 JSON 回退为纯文本", () => {
    const result = parseNoteContent("{not json");
    expect(result.text).toBe("{not json");
    expect(result.images).toEqual([]);
  });

  it("JSON 缺少 images 字段时回退为纯文本", () => {
    const result = parseNoteContent('{"text":"只有文字"}');
    expect(result.text).toBe('{"text":"只有文字"}');
    expect(result.images).toEqual([]);
  });

  it("images 中过滤非字符串项", () => {
    const content = '{"text":"t","images":["a1",123,null,"a2"]}';
    const result = parseNoteContent(content);
    expect(result.images).toEqual(["a1", "a2"]);
  });

  it("images 为空数组", () => {
    const content = '{"text":"纯文字","images":[]}';
    const result = parseNoteContent(content);
    expect(result.text).toBe("纯文字");
    expect(result.images).toEqual([]);
  });
});

describe("serializeNoteContent", () => {
  it("序列化为 JSON 字符串", () => {
    const result = serializeNoteContent("文字", ["a1", "a2"]);
    const parsed = JSON.parse(result);
    expect(parsed.text).toBe("文字");
    expect(parsed.images).toEqual(["a1", "a2"]);
  });

  it("空文字 + 空图片", () => {
    const result = serializeNoteContent("", []);
    const parsed = JSON.parse(result);
    expect(parsed.text).toBe("");
    expect(parsed.images).toEqual([]);
  });
});

describe("往返一致性", () => {
  it("serialize → parse 往返一致", () => {
    const text = "测试备注内容";
    const images = ["att-1", "att-2", "att-3"];
    const serialized = serializeNoteContent(text, images);
    const parsed = parseNoteContent(serialized);
    expect(parsed.text).toBe(text);
    expect(parsed.images).toEqual(images);
  });

  it("含特殊字符的 text 往返一致", () => {
    const text = '包含"引号"和\\反斜杠\n换行';
    const images: string[] = [];
    const serialized = serializeNoteContent(text, images);
    const parsed = parseNoteContent(serialized);
    expect(parsed.text).toBe(text);
    expect(parsed.images).toEqual(images);
  });
});
