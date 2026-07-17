/**
 * 标签选择下拉（v2.6.23 T-1078 重构）
 *
 * v2.6.23 用户需求：
 * - 输入 `#` 弹出**下拉选择标签**（**不搜索**）—— 显示所有已有标签
 * - 点击标签 → 在 TaskInputBar 中**追加/替换** `#标签名`
 * - 不再有"创建新标签"按钮（v2.6.23 #3 二次修复后）—— 用户直接输入 `#标签A` + Enter 自动创建
 *
 * 行为：
 * - 显示所有已有标签（一级 + 二级，分组）
 * - ↑/↓ 切换、Enter 选中、Esc 关闭
 * - 选中：调用 onSelect(tag) → TaskInputBar 写入 `#标签名`
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Hash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { lightenColor } from "@/lib/tags";
import type { Tag } from "@/types/tag";

interface Props {
  open: boolean;
  /** 仍保留 query prop（TaskInputBar 传入），但仅用于显示"将创建 XXX"的提示，不再用于过滤 */
  query?: string;
  tags: Tag[];
  onSelect: (tag: Tag) => void;
  onClose: () => void;
}

export function TagSuggestPopover({ open, query = "", tags, onSelect, onClose }: Props) {
  const [highlight, setHighlight] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  // v2.6.23 T-1078 重构：不再过滤，按树形分组显示
  const grouped = useMemo(() => {
    const roots = tags.filter((t) => !t.parent_id);
    return roots
      .sort((a, b) => (b.pinned - a.pinned) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((root) => ({
        root,
        children: tags
          .filter((t) => t.parent_id === root.id)
          .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
      }));
  }, [tags]);

  // 平铺用于键盘导航
  const flatList = useMemo(() => grouped.flatMap((g) => [g.root, ...g.children]), [grouped]);

  useEffect(() => {
    setHighlight(0);
  }, [open]);

  // 键盘事件
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlight((h) => Math.min(h + 1, flatList.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => Math.max(h - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (flatList[highlight]) onSelect(flatList[highlight]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, highlight, flatList, onSelect, onClose]);

  // 自动滚动到高亮项
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLButtonElement>(`[data-tag-hl="${highlight}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlight, open]);

  if (!open) return null;

  return (
    <div
      className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-auto rounded-md border border-border bg-popover shadow-md"
      data-testid="tag-suggest-popover"
    >
      {/* 顶部提示 */}
      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        <Hash className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="flex-1 text-xs text-muted-foreground">
          {query
            ? `将选择已有标签（输入 #${query} 后按 Enter 自动创建）`
            : "选择已有标签（点击或 ↑↓ + Enter）"}
        </span>
        <Button
          size="sm"
          variant="ghost"
          onClick={onClose}
          className="h-6 px-2 text-xs"
          data-testid="tag-suggest-cancel"
        >
          取消
        </Button>
      </div>

      {/* 树形列表 */}
      <div ref={listRef} className="py-1" data-testid="tag-suggest-list">
        {grouped.length === 0 && (
          <p className="px-2 py-2 text-xs text-muted-foreground">暂无标签</p>
        )}
        {grouped.map((g) => {
          const rootIdx = flatList.findIndex((t) => t.id === g.root.id);
          return (
            <div key={g.root.id}>
              {/* 一级标签 */}
              <button
                type="button"
                onClick={() => onSelect(g.root)}
                className={cn(
                  "flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm transition-colors",
                  rootIdx === highlight ? "bg-secondary" : "hover:bg-secondary/50",
                )}
                data-testid={`tag-suggest-item-${g.root.id}`}
                data-tag-hl={rootIdx}
              >
                <span
                  className="h-3 w-3 flex-shrink-0 rounded-sm"
                  style={{ backgroundColor: g.root.color }}
                />
                {g.root.icon && <span aria-hidden>{g.root.icon}</span>}
                <span className="flex-1 truncate font-medium">{g.root.name}</span>
                <span
                  className="rounded-full px-1.5 text-[10px]"
                  style={{
                    backgroundColor: lightenColor(g.root.color, 0.18),
                    color: "#111827",
                  }}
                >
                  根
                </span>
              </button>
              {/* 二级标签 */}
              {g.children.map((c) => {
                const childIdx = flatList.findIndex((t) => t.id === c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelect(c)}
                    className={cn(
                      "flex w-full items-center gap-2 pl-6 pr-2 py-1 text-left text-sm transition-colors",
                      childIdx === highlight ? "bg-secondary" : "hover:bg-secondary/50",
                    )}
                    data-testid={`tag-suggest-item-${c.id}`}
                    data-tag-hl={childIdx}
                  >
                    <span
                      className="h-2.5 w-2.5 flex-shrink-0 rounded-sm"
                      style={{ backgroundColor: c.color }}
                    />
                    {c.icon && <span aria-hidden>{c.icon}</span>}
                    <span className="flex-1 truncate text-xs">{c.name}</span>
                    <span
                      className="rounded-full px-1.5 text-[10px]"
                      style={{
                        backgroundColor: lightenColor(c.color, 0.18),
                        color: "#111827",
                      }}
                    >
                      子
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
