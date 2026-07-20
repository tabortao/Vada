/**
 * 关键词高亮工具（v2.8.1）
 *
 * 用途：全局搜索结果中把命中的关键词片段包成 <mark> 元素，便于视觉定位。
 *
 * 设计：
 * - 纯函数：返回 React 节点数组（字符串片段 + <mark> 元素交替）
 * - 大小写不敏感（与 [globalSearch](file:///d:/Code/Rust/Vada/src/lib/search.ts) 搜索规则一致）
 * - query 为空 / 命中数为 0 时返回原文本（包在 fragment 里）
 * - 中文按字 substring 匹配（与搜索一致）
 * - 不依赖 React 运行时（仅返回 ReactNode），便于单测断言结构
 *
 * 性能：
 * - 内部一次 toLowerCase() + indexOf 循环
 * - 适用于搜索结果列表这种短文本（≤ 200 字），无须 memo
 */
import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** 高亮片段节点类型 */
export type HighlightPart =
  | { kind: "text"; value: string }
  | { kind: "match"; value: string };

/**
 * 拆分字符串为「文本片段 + 匹配片段」交替的数组
 *
 * - 大小写不敏感
 * - query 为空时返回 [{ kind: "text", value: text }]
 * - 多处命中：全部标记
 *
 * @example
 * highlightParts("完成周报并发送邮件", "周报")
 * // → [
 * //   { kind: "text", value: "完成" },
 * //   { kind: "match", value: "周报" },
 * //   { kind: "text", value: "并发送邮件" },
 * // ]
 */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const q = query.trim();
  if (!q) return [{ kind: "text", value: text }];
  if (!text) return [{ kind: "text", value: "" }];

  const lowerText = text.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: HighlightPart[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const idx = lowerText.indexOf(lowerQ, cursor);
    if (idx < 0) {
      parts.push({ kind: "text", value: text.slice(cursor) });
      break;
    }
    if (idx > cursor) {
      parts.push({ kind: "text", value: text.slice(cursor, idx) });
    }
    parts.push({ kind: "match", value: text.slice(idx, idx + q.length) });
    cursor = idx + q.length;
  }
  return parts;
}

/**
 * 把 highlight 片段渲染为 React 节点
 *
 * - 默认 <mark> 样式：bg-yellow-200/70 dark:bg-yellow-900/40 text-foreground
 * - matchClassName：可覆盖 mark 的样式
 * - textClassName：可覆盖普通文本的样式
 *
 * 使用：
 * ```tsx
 * <span>{renderHighlight(parts)}</span>
 * ```
 */
export function renderHighlight(
  parts: HighlightPart[],
  options: { matchClassName?: string; textClassName?: string } = {},
): ReactNode {
  const { matchClassName, textClassName } = options;
  return parts.map((p, i) => {
    if (p.kind === "text") {
      if (!p.value) return null;
      return textClassName ? (
        <span key={i} className={textClassName}>
          {p.value}
        </span>
      ) : (
        <Fragment key={i}>{p.value}</Fragment>
      );
    }
    return (
      <mark
        key={i}
        className={cn(
          "rounded-sm bg-yellow-200/70 px-0.5 text-foreground dark:bg-yellow-900/40",
          matchClassName,
        )}
        data-testid="search-highlight"
      >
        {p.value}
      </mark>
    );
  });
}

/**
 * 一站式：传入 text + query → 返回 React 节点数组
 *
 * 大多数场景直接用此函数即可：
 * ```tsx
 * <span>{highlight("完成周报并发送邮件", "周报")}</span>
 * ```
 */
export function highlight(
  text: string,
  query: string,
  options: { matchClassName?: string; textClassName?: string } = {},
): ReactNode {
  return renderHighlight(highlightParts(text, query), options);
}
