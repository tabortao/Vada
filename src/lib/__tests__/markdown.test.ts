// Markdown 渲染工具单测（T-1032 / v2.5.1）
//
// 覆盖：
// 1. 常见 Markdown 语法（# / ## / - / ** / `code` / 链接）正确解析
// 2. XSS 防护：<script> / onerror 等被清洗
// 3. 空内容 / 解析失败兜底
// 4. 中文 / Unicode 不被破坏

import { describe, it, expect } from "vitest";

import { renderMarkdown } from "../markdown";

describe("renderMarkdown", () => {
  it("renders H1 / H2", () => {
    const out = renderMarkdown("# 标题\n\n## 子标题");
    expect(out).toContain("<h1>标题</h1>");
    expect(out).toContain("<h2>子标题</h2>");
  });

  it("renders unordered list with nested items", () => {
    const out = renderMarkdown("- 第一\n- 第二\n  - 嵌套");
    expect(out).toContain("<ul>");
    expect(out).toContain("<li>第一</li>");
    expect(out).toContain("<li>第二");
    expect(out).toContain("<li>嵌套</li>");
  });

  it("renders ordered list", () => {
    const out = renderMarkdown("1. 步骤一\n2. 步骤二");
    expect(out).toContain("<ol>");
    expect(out).toContain("<li>步骤一</li>");
    expect(out).toContain("<li>步骤二</li>");
  });

  it("renders bold and italic", () => {
    const out = renderMarkdown("**加粗** 和 *斜体*");
    expect(out).toContain("<strong>加粗</strong>");
    expect(out).toContain("<em>斜体</em>");
  });

  it("renders inline code and code block", () => {
    const out = renderMarkdown("行内 `code`\n\n```\n块代码\n```");
    expect(out).toContain("<code>code</code>");
    expect(out).toContain("<pre>");
    expect(out).toContain("<code>块代码");
  });

  it("renders links", () => {
    const out = renderMarkdown("[Vada](https://example.com)");
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain(">Vada</a>");
  });

  it("renders blockquote", () => {
    const out = renderMarkdown("> 引用文本");
    expect(out).toContain("<blockquote>");
    expect(out).toContain("引用文本");
  });

  it("preserves Chinese text and Unicode", () => {
    const out = renderMarkdown("# 海绵城市 评估报告\n- 完成 5 项任务");
    expect(out).toContain("海绵城市");
    expect(out).toContain("完成 5 项任务");
  });

  it("returns empty string for empty / whitespace input", () => {
    expect(renderMarkdown("")).toBe("");
    expect(renderMarkdown("   \n  \n")).toBe("");
  });

  it("strips <script> tags (XSS protection)", () => {
    const out = renderMarkdown("# Title\n\n<script>alert('xss')</script>");
    expect(out).not.toContain("<script>");
    expect(out).not.toContain("alert(");
  });

  it("strips onerror event handlers (XSS protection)", () => {
    const out = renderMarkdown('<img src="x" onerror="alert(1)">');
    expect(out).not.toContain("onerror");
    expect(out).not.toContain("alert(1)");
  });

  it("strips javascript: URLs (XSS protection)", () => {
    const out = renderMarkdown("[click](javascript:alert(1))");
    // DOMPurify 默认会清掉 javascript: 协议
    expect(out).not.toMatch(/href="javascript:/);
  });

  it("renders the weekly report template correctly", () => {
    // 还原真实场景
    const template = `# 周报（{{报告周期}}）

> 生成日期：{{生成日期}}

## 本周完成

{{本周完成任务列表}}

- 完成任务：{{完成任务数}} / {{总任务数}}（{{完成率}}）
`;
    const filled = template
      .replace("{{报告周期}}", "2026-W28")
      .replace("{{生成日期}}", "2026-07-12T10:00:00Z")
      .replace("{{本周完成任务列表}}", "1. ✅ 完成 A\n2. ✅ 完成 B")
      .replace("{{完成任务数}}", "2")
      .replace("{{总任务数}}", "2")
      .replace("{{完成率}}", "100.0%");
    const out = renderMarkdown(filled);
    expect(out).toContain("<h1>周报（2026-W28）</h1>");
    expect(out).toContain("<blockquote>");
    expect(out).toContain("2026-07-12T10:00:00Z");
    expect(out).toContain("<h2>本周完成</h2>");
    expect(out).toContain("✅ 完成 A");
    expect(out).toContain("100.0%");
  });
});
