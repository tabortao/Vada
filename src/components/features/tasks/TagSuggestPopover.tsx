/**
 * 标签选择弹窗（v2.6.23 T-1077）
 *
 * 输入框输入 # 触发；显示已有标签列表 + 「创建新标签」入口。
 *
 * 行为：
 * - ↑/↓ 切换、Enter 选中、Esc 关闭
 * - 选中：调用 onSelect(tag)
 * - 「创建新标签」：调用 onCreate(name) → 返回新 tag → 仍然 onSelect
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Hash, Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { lightenColor, isValidTagName } from "@/lib/tags";
import type { Tag } from "@/types/tag";

interface Props {
  open: boolean;
  query: string;
  tags: Tag[];
  onSelect: (tag: Tag) => void;
  onCreate?: (name: string) => Promise<Tag>;
  onClose: () => void;
}

export function TagSuggestPopover({ open, query, tags, onSelect, onCreate, onClose }: Props) {
  const [editing, setEditing] = useState(query);
  const [highlight, setHighlight] = useState(0);
  const [creating, setCreating] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEditing(query);
    setHighlight(0);
  }, [query, open]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    if (!q) return tags;
    return tags.filter(
      (t) => t.name.toLowerCase().includes(q) || (t.icon ?? "").includes(q),
    );
  }, [tags, query]);

  // 创建新标签的入口：query 非空 + 不与现有标签重名 + 校验通过
  const showCreate =
    !!onCreate &&
    query.trim().length > 0 &&
    isValidTagName(query.trim()) &&
    !tags.some((t) => t.name === query.trim());

  // 总选项数：filtered + 可选 create
  const total = filtered.length + (showCreate ? 1 : 0);

  // 键盘事件
  useEffect(() => {
    if (!open) return;
    const onKey = async (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlight((h) => Math.min(h + 1, total - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => Math.max(h - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (highlight < filtered.length) {
          onSelect(filtered[highlight]);
        } else if (showCreate) {
          // showCreate 本身已经检查过 onCreate 存在，无需再判定
          await handleCreate();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, highlight, filtered, showCreate, total]);

  const handleCreate = async () => {
    if (!onCreate) return;
    setCreating(true);
    try {
      const newTag = await onCreate(query.trim());
      onSelect(newTag);
    } finally {
      setCreating(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-auto rounded-md border border-border bg-popover shadow-md"
      data-testid="tag-suggest-popover"
    >
      {/* 顶部输入框 */}
      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        <Search className="h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={editing}
          onChange={(e) => setEditing(e.target.value)}
          placeholder="搜索或输入新标签"
          className="h-6 flex-1 border-0 px-1 text-xs focus-visible:ring-0"
          autoFocus
          data-testid="tag-suggest-input"
        />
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

      {/* 列表 */}
      <div ref={listRef} className="py-1" data-testid="tag-suggest-list">
        {filtered.length === 0 && !showCreate && (
          <p className="px-2 py-2 text-xs text-muted-foreground">无匹配标签</p>
        )}
        {filtered.map((tag, i) => (
          <button
            key={tag.id}
            type="button"
            onClick={() => onSelect(tag)}
            className={cn(
              "flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm transition-colors",
              i === highlight ? "bg-secondary" : "hover:bg-secondary/50",
            )}
            data-testid={`tag-suggest-item-${tag.id}`}
          >
            <span
              className="h-3 w-3 flex-shrink-0 rounded-sm"
              style={{ backgroundColor: tag.color }}
            />
            {tag.icon && <span aria-hidden>{tag.icon}</span>}
            <span className="flex-1 truncate">{tag.name}</span>
            <span
              className="rounded-full px-1.5 text-[10px]"
              style={{ backgroundColor: lightenColor(tag.color, 0.18), color: tag.color }}
            >
              {tag.parent_id ? "子" : "根"}
            </span>
          </button>
        ))}
        {showCreate && (
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating}
            className={cn(
              "flex w-full items-center gap-2 border-t border-border px-2 py-1.5 text-left text-sm transition-colors",
              highlight === filtered.length ? "bg-secondary" : "hover:bg-secondary/50",
            )}
            data-testid="tag-suggest-create"
          >
            <Plus className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="flex-1 truncate">创建「#{query.trim()}」</span>
            {creating && <span className="text-xs text-muted-foreground">…</span>}
          </button>
        )}
      </div>
    </div>
  );
}
