/**
 * 标签徽章（v2.6.23 T-1077）
 *
 * - 底纹：color + 18% alpha（lightenColor）
 * - 文字：color 本身（饱和度保留）
 * - emoji + name
 * - 可选 onClick / onRemove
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
      style={{ backgroundColor: bg, color: tag.color }}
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
