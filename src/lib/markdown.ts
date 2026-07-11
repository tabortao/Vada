// Markdown 渲染工具（T-1032 / v2.5.1）
//
// 用途：报告模块的 Markdown 预览（`ReportPreview`）
// 选型理由（D-118）：
// - `marked` 体积小、零依赖、API 简单
// - `DOMPurify` XSS 清洗（用户自产内容 + 任务标题拼接的占位符值可能有 HTML 字符）
// - 不引入 `react-markdown`：依赖多、bundle 体积翻倍

import DOMPurify from "dompurify";
import { marked } from "marked";

/**
 * 把 Markdown 文本解析 + 清洗为安全 HTML
 *
 * - `marked.parse` 默认 `gfm: true` / `breaks: false`,符合中文报告场景
 * - `DOMPurify.sanitize` 默认白名单足够(不含 `<script>` / `<iframe>` / `on*` 事件)
 * - 失败兜底：marked 抛错时返回 `<p>{content}</p>`(纯文本,避免整段空白)
 *
 * @example
 * renderMarkdown("# 标题\n- 列表项")  // "<h1>标题</h1><ul><li>列表项</li></ul>"
 */
export function renderMarkdown(content: string): string {
  if (!content || !content.trim()) return "";
  try {
    const rawHtml = marked.parse(content, { async: false }) as string;
    return DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
    });
  } catch {
    // 兜底：解析失败时按段落拆分,转义后用 <p> 包裹
    const escaped = content
      .split(/\n{2,}/)
      .map((p) => p.replace(/[&<>"']/g, (c) => {
        switch (c) {
          case "&": return "&amp;";
          case "<": return "&lt;";
          case ">": return "&gt;";
          case '"': return "&quot;";
          case "'": return "&#39;";
          default: return c;
        }
      }))
      .map((p) => `<p>${p.replace(/\n/g, "<br/>")}</p>`)
      .join("");
    return escaped;
  }
}
