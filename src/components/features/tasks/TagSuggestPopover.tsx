/**
 * 标签选择下拉（v2.6.24 T-1079 第九次迭代）
 *
 * 用户需求（v2.6.24 第九次迭代）：
 * - 输入 `#` → 弹窗弹出，**按输入字符筛选**已有标签（如「#标」→ 筛出「标签a / 标签b」）
 * - **一级标签和二级标签一起筛选**（v2.6.24 用户反馈）：输入 `#重` 时，
 *   一级「重要」+ 二级「重点」（不管它的父级是否匹配 query）都应被筛出
 * - 选中后**追加一个空格**到 input 末尾，光标停在空格后，用户可立即输入任务名
 * - 选中后调 `onSelect(tag)` → `TaskInputBar.appendHashToTitle` 拼出 `#标签名 `
 *
 * 行为：
 * - 筛选规则：`tag.name` 含 `query`（不区分大小写）
 * - **补回父标签**：若 child 匹配但其 parent 不在 matched 中 → 把 parent 也加入 matched
 *   - 原因：树形渲染要求 child 必须挂载在 parent 下；若 parent 不在 matched → child 会"消失"
 *   - 例：tags = `[重要, A, 重点(子 of A)]`，query = `重` → matched = `[重要, A, 重点]`
 *     - 重要：root，children = []
 *     - A：root（被补回），children = [重点]
 * - 选中：调用 `onSelect(tag)` → TaskInputBar 写入 `#标签名` + 尾随空格
 * - ↑/↓ 切换、Enter 选中、Esc 关闭
 * - 空 query：显示所有标签（树形分组）
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Hash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { lightenColor } from "@/lib/tags";
import type { Tag } from "@/types/tag";

interface Props {
  open: boolean;
  /** `#` 之后到光标处的字符（用于按名字筛选） */
  query?: string;
  tags: Tag[];
  onSelect: (tag: Tag) => void;
  onClose: () => void;
  /**
   * v2.7.13：定位模式
   * - `"absolute"`（默认）：`absolute left-0 right-0 top-full z-50 mt-1` —— 主窗口 TaskInputBar 用
   *   弹窗浮在 textarea 下方，参与任务列表区域（主窗口空间充足）
   * - `"static"`：作为父容器的 flex 子项（`w-full`），**参与布局** → 父容器自动撑高
   *   快捷录入 QuickAddWindow 用，弹窗不会溢出窗口底边被裁剪
   */
  placement?: "absolute" | "static";
}

export function TagSuggestPopover({
  open,
  query = "",
  tags,
  onSelect,
  onClose,
  placement = "absolute",
}: Props) {
  const [highlight, setHighlight] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  // v2.6.24 T-1079 第九次迭代：按 query 子串筛选（不区分大小写）+ 树形分组 + 补回父标签
  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    // 先按名字筛选（任何含 query 子串的标签）
    const directMatches = q
      ? tags.filter((t) => t.name.toLowerCase().includes(q))
      : tags;

    // 关键：补回所有「匹配 child 的 parent」（树形渲染的 parent 必须在 matched 中）
    // 否则若 parent.name 不含 query，它就不会出现在 roots，child 也就无法渲染
    // 例：query="重"、directMatches=[重要, 重点(子 of A)]、A.name 不含"重"
    //   → 补回 A，matched = [重要, A, 重点]，A 下挂载 重点
    let matched = directMatches;
    if (q) {
      const childParentIds = new Set(
        directMatches
          .filter((t) => t.parent_id)
          .map((t) => t.parent_id as string),
      );
      if (childParentIds.size > 0) {
        const missingParents = tags.filter(
          (t) => childParentIds.has(t.id) && !directMatches.includes(t),
        );
        if (missingParents.length > 0) {
          matched = [...directMatches, ...missingParents];
        }
      }
    }

    const roots = matched.filter((t) => !t.parent_id);
    return roots
      .sort(
        (a, b) =>
          (b.pinned - a.pinned) ||
          a.sort_order - b.sort_order ||
          a.name.localeCompare(b.name),
      )
      .map((root) => ({
        root,
        children: matched
          .filter((t) => t.parent_id === root.id)
          .sort(
            (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
          ),
      }));
  }, [tags, query]);

  // 平铺用于键盘导航
  const flatList = useMemo(() => grouped.flatMap((g) => [g.root, ...g.children]), [grouped]);

  // 弹窗打开或 query 变化时把高亮归零
  useEffect(() => {
    setHighlight(0);
  }, [open, query]);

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

  // v2.7.13：placement 控制弹窗定位方式
  // - absolute（默认）：浮在 textarea 下方，主窗口足够大，不会被裁剪
  // - static：作为 flex 子项参与布局（快捷录入 QuickAddWindow 防止弹窗被窗口底边遮挡）
  const popoverClassName = cn(
    placement === "absolute"
      ? "absolute left-0 right-0 top-full z-50 mt-1"
      : "relative w-full mt-1",
    "max-h-60 overflow-auto rounded-md border border-border bg-popover shadow-md"
  );

  return (
    <div
      className={popoverClassName}
      data-testid="tag-suggest-popover"
      data-placement={placement}
    >
      {/* 顶部提示 */}
      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        <Hash className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="flex-1 text-xs text-muted-foreground" data-testid="tag-suggest-hint">
          {query
            ? `筛选 #${query}（点击或 ↑↓ + Enter 选择，输入 Enter 自动创建）`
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
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {query ? `没有匹配 #${query} 的标签，按 Enter 创建` : "暂无标签"}
          </p>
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
