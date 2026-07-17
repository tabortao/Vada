/**
 * 标签徽章列表（v2.6.23 T-1077）
 *
 * 渲染一组 TagBadge。超过 maxVisible 时折叠为「+N」徽章。
 *
 * 顺序：按 tags 数组顺序（保序），截前 maxVisible，剩余合并为 +N。
 */

import { useState } from "react";
import { TagBadge } from "./TagBadge";
import { cn } from "@/lib/cn";
import type { Tag } from "@/types/tag";

interface Props {
  tagIds: string[];
  tags: Tag[];
  maxVisible?: number;
  onTagClick?: (tag: Tag) => void;
  onTagRemove?: (tag: Tag) => void;
  size?: "sm" | "md";
  className?: string;
}

export function TagBadgeList({
  tagIds,
  tags,
  maxVisible = 2,
  onTagClick,
  onTagRemove,
  size = "sm",
  className,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  if (tagIds.length === 0) return null;

  const map = new Map(tags.map((t) => [t.id, t]));
  const ordered = tagIds
    .map((id) => map.get(id))
    .filter((t): t is Tag => !!t);

  if (ordered.length === 0) return null;

  const visible = expanded ? ordered : ordered.slice(0, maxVisible);
  const hiddenCount = ordered.length - visible.length;

  return (
    <span
      className={cn("inline-flex flex-wrap items-center gap-1", className)}
      data-testid="tag-badge-list"
    >
      {visible.map((tag) => (
        <TagBadge
          key={tag.id}
          tag={tag}
          size={size}
          onClick={onTagClick ? () => onTagClick(tag) : undefined}
          onRemove={onTagRemove ? () => onTagRemove(tag) : undefined}
        />
      ))}
      {hiddenCount > 0 && !expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-secondary/80"
          data-testid="tag-badge-list-more"
        >
          +{hiddenCount}
        </button>
      )}
    </span>
  );
}
