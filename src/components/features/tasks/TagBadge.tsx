/**
 * 标签徽章（v2.6.23 T-1077 → T-1078 文字色修复）
 *
 * - 底纹：color + 18% alpha（lightenColor）
 * - 文字：**深色**（接近黑色 #111827）— 浅底纹上保证可读性
 *   v2.6.22 之前用 `color: tag.color` 让文字色和底纹同色，在浅色标签上几乎看不清
 * - emoji + name
 * - 可选 onClick / onRemove
 *
 * v2.6.23 T-1078 修复（用户反馈 #2）：
 * - **之前**：文字色 = `tag.color`（与底纹同色），在浅色标签上完全看不清
 * - **现在**：文字色 = `#111827`（深色），保证可读性
 */

import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { lightenColor } from "@/lib/tags";
import type { Tag } from "@/types/tag";

interface Props {
  tag: Tag;
  size?: "sm" | "md";
  onClick?: () => void;
  onRemove?: () => void;
  className?: string;
}

export function TagBadge({ tag, size = "sm", onClick, onRemove, className }: Props) {
  const bg = lightenColor(tag.color, 0.18);
  const isSm = size === "sm";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-medium",
        isSm ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs",
        onClick && "cursor-pointer hover:opacity-80",
        className,
      )}
      style={{ backgroundColor: bg, color: "#111827" }}
      onClick={onClick}
      data-testid={`tag-badge-${tag.id}`}
    >
      {tag.icon && (
        <span className="leading-none" aria-hidden>
          {tag.icon}
        </span>
      )}
      <span data-testid={`tag-badge-name-${tag.id}`}>{tag.name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="-mr-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full hover:bg-black/10"
          aria-label={`移除标签 ${tag.name}`}
          data-testid={`tag-badge-remove-${tag.id}`}
        >
          <X className="h-2.5 w-2.5" />
        </button>
      )}
    </span>
  );
}
