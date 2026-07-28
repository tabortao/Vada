/**
 * Markdown 轻量渲染组件（v2.11.4 T-3011）
 *
 * **目的**：在 AI 助理消息气泡中渲染 Markdown 文本，支持：
 * - 标题（h1-h6）、段落
 * - 加粗、斜体、删除线、内联代码
 * - 代码块（pre/code，含语言标识）
 * - 列表（有序 / 无序）
 * - 引用块（blockquote）
 * - 链接（外链自动新窗口打开）
 * - 表格
 * - 水平线
 *
 * **技术选型**：
 * - `marked` 解析 Markdown → HTML（已在 [package.json](file:///d:/Code/Rust/Vada/package.json) 中）
 * - `dompurify` 清洗 HTML 防 XSS（已在 [package.json](file:///d:/Code/Rust/Vada/package.json) 中）
 * - 不使用 react-markdown（避免引入额外依赖 + 体积更小）
 *
 * **样式**：内联手写 Tailwind 类（项目未装 @tailwindcss/typography 插件）
 *
 * **v2.26.0 / T-3093-10 流式降级**：
 * - `streaming=true` 时直接 `<pre>` 原样输出，跳过 marked + DOMPurify
 * - 原因：流式文本频繁变动（每 chunk 一次 setState）→ 反复解析 marked 会卡顿
 * - `<pre>` + `whitespace-pre-wrap` 保留换行 + 字体，视觉一致
 *
 * **使用**：
 * ```tsx
 * <Markdown content={message.content} />
 * <Markdown content={message.content} streaming />
 * ```
 */
import { useMemo } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";

interface MarkdownProps {
  /** Markdown 原文 */
  content: string;
  /** 自定义 className（外层 div） */
  className?: string;
  /**
   * v2.26.0 / T-3093-10：是否流式输出中
   *
   * - true：跳过 marked + DOMPurify，直接 `<pre>` 原样渲染（避免长文反复解析卡顿）
   * - false（默认）：正常 Markdown 解析
   *
   * 流式结束后会自动切回 false，下一次渲染会走正常路径（按 content 重新 useMemo）。
   */
  streaming?: boolean;
}

// 配置 marked：开启 GFM（GitHub Flavored Markdown）+ 代码高亮占位
marked.setOptions({
  gfm: true,
  breaks: true, // 换行变 <br>
});

/**
 * Markdown 渲染
 *
 * - 同步解析 + 同步清洗（marked 异步 API 复杂，此处用同步足够）
 * - 用 useMemo 避免每次渲染重新解析
 *
 * **v2.26.0 / T-3093-10 流式分支**：
 * - streaming=true → 直接 `<pre>` 原样输出，0 解析开销
 * - streaming=false → 既有 useMemo + marked + DOMPurify 流程
 */
export function Markdown({ content, className, streaming = false }: MarkdownProps) {
  // v2.26.0 / T-3093-10：流式降级
  if (streaming) {
    return (
      <pre
        data-testid="markdown-streaming"
        className={[
          "markdown-body",
          "font-sans text-xs leading-relaxed whitespace-pre-wrap",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {content}
      </pre>
    );
  }

  const html = useMemo(() => {
    if (!content) return "";
    const raw = marked.parse(content, { async: false }) as string;
    // DOMPurify 清洗：移除 <script> 等危险标签
    return DOMPurify.sanitize(raw, {
      ALLOWED_TAGS: [
        "h1", "h2", "h3", "h4", "h5", "h6",
        "p", "br", "hr", "div", "span",
        "strong", "em", "del", "s", "code", "pre", "kbd", "mark",
        "ul", "ol", "li",
        "blockquote",
        "a", "img",
        "table", "thead", "tbody", "tr", "th", "td",
        "input", // 任务列表
      ],
      ALLOWED_ATTR: ["href", "title", "src", "alt", "class", "target", "rel", "checked", "disabled", "type"],
    });
  }, [content]);

  return (
    <div
      className={["markdown-body", "text-xs leading-relaxed", className].filter(Boolean).join(" ")}
      // DOMPurify 清洗过的安全 HTML
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
