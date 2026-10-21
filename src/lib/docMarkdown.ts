/**
 * 项目文档 Markdown 渲染（v2.29.0）
 *
 * 复用 marked + DOMPurify（与 AI 消息 / 报告一致），额外处理：
 * - 本地图片绝对路径（`C:\...` / `\\server\...` / `/home/...`）→ Tauri asset URL
 * - 外链自动 `target=_blank` + `rel=noopener noreferrer`
 */

import DOMPurify from "dompurify";
import { marked } from "marked";
import { convertFileSrc } from "@tauri-apps/api/core";

/** 是否为本地文件系统路径（而非 http(s) / data 等 URL） */
export function isLocalImagePath(src: string): boolean {
  if (!src) return false;
  if (/^[a-zA-Z]:[\\/]/.test(src)) return true; // Windows 盘符
  if (src.startsWith("\\\\") || src.startsWith("//")) return true; // UNC
  return src.startsWith("/") && !src.startsWith("//");
}

/**
 * marked 会把 Windows 路径中的反斜杠当作转义符吞掉
 * （`C:\docs\a.png` → `C:docsa.png`），且带空格的路径需要尖括号包裹。
 * 渲染前先把图片 / 链接目标中的本地路径统一成正斜杠形式。
 */
function normalizeLocalDestinations(markdown: string): string {
  return markdown.replace(
    /(!?\[[^\]]*\]\()\s*<?((?:[a-zA-Z]:|\\\\)[^)\n>]*)>?\s*\)/g,
    (_match, prefix: string, rawPath: string) => {
      const path = rawPath.trim().replace(/\\/g, "/");
      return `${prefix}${/\s/.test(path) ? `<${path}>` : path})`;
    },
  );
}

/** marked 会把路径中的空格编码为 %20，转 asset URL 前需要还原 */
function decodeLocalSrc(src: string): string {
  try {
    return decodeURIComponent(src);
  } catch {
    return src;
  }
}

/** 在 DOMPurify 默认 URI 白名单基础上放行 Tauri asset 协议 */
const ALLOWED_URI =
  /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|asset):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i;

/** 把 Markdown 解析为可安全渲染的 HTML（含本地图片地址转换） */
export function renderDocMarkdown(content: string): string {
  if (!content || !content.trim()) return "";
  const raw = marked.parse(normalizeLocalDestinations(content), {
    async: false,
    gfm: true,
    breaks: true,
  }) as string;

  // 本地路径必须在清洗前转换，否则会被 DOMPurify 当作未知协议移除
  const draft = new DOMParser().parseFromString(raw, "text/html");
  draft.querySelectorAll("img[src]").forEach((img) => {
    const src = img.getAttribute("src") ?? "";
    if (isLocalImagePath(src)) {
      img.setAttribute("src", convertFileSrc(decodeLocalSrc(src)));
    }
  });
  const clean = DOMPurify.sanitize(draft.body.innerHTML, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["target", "rel"],
    ALLOWED_URI_REGEXP: ALLOWED_URI,
  });

  const parsed = new DOMParser().parseFromString(clean, "text/html");
  parsed.querySelectorAll("a[href]").forEach((a) => {
    const href = a.getAttribute("href") ?? "";
    if (/^https?:\/\//i.test(href)) {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    }
  });
  return parsed.body.innerHTML;
}
