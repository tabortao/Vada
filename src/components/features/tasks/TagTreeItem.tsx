/**
 * 标签树单项（v2.6.23 T-1076）
 *
 * v2.19.0 DOM 顺序：折叠 chevron（仅一级）+ 图标（emoji 或默认 Bookmark）+ 名称 + 置顶标记 +
 * `<div ml-auto>` 包裹的颜色圆点 + 任务数（始终在最右） + hover 操作区（位于颜色/数量右侧）。
 * 左侧 3px 色条已移除（v2.18.2），颜色改以右侧圆点形式显示；本次 v2.19.0 进一步把圆点+数量
 * 用 `ml-auto` 推到行尾，hover 操作出现在它们右侧，避免 hover 时把颜色/数量挤到中间。
 *
 * v2.19.0 默认图标：node.icon 为空时渲染 `<Bookmark />`（书签），不再留空。
 *
 * 菜单项：
 * - 一级：编辑 / 置顶 / 添加子标签 / 删除
 * - 二级：编辑 / 置顶 / 删除
 *
 * 选中态：`?tag=<id>` URL 参数
 */

import { useState, useRef, useEffect } from "react";
import { ChevronDown, ChevronRight, MoreHorizontal, Plus, Pin, Trash2, Pencil, Bookmark } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useSetTagPinned, useDeleteTag } from "@/hooks/useTags";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import type { TagNode } from "@/lib/tags";
import { toast } from "sonner";

const COLLAPSED_KEY = "tags.tree.collapsed";

interface Props {
  /** 标签节点（必须含 children 字段以便递归渲染） */
  node: TagNode;
  /** 添加子标签 / 编辑时回调 */
  onAddChild?: (parent: TagNode) => void;
  onEdit?: (tag: TagNode) => void;
  /** 嵌套深度（0 = 一级；1 = 二级） */
  depth?: number;
}

export function TagTreeItem({ node, onAddChild, onEdit, depth = 0 }: Props) {
  const [searchParams, setSearchParams] = useSearchParams();
  const selected = searchParams.get("tag") === node.id;
  const isRoot = depth === 0;

  // 折叠状态（仅一级有 children 时）
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = window.localStorage.getItem(COLLAPSED_KEY);
      return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      return new Set();
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_KEY, JSON.stringify(Array.from(collapsed)));
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  const setPinned = useSetTagPinned();
  const deleteTag = useDeleteTag();
  const confirm = useConfirm();

  const handleSelect = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (selected) next.delete("tag");
      else next.set("tag", node.id);
      return next;
    });
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: "删除标签",
      description: `确定删除标签「${node.icon ?? ""}${node.name}」？\n\n此操作不可撤销。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    try {
      await deleteTag.mutateAsync(node.id);
      toast.success("标签已删除");
    } catch (e) {
      toast.error(`删除失败：${e}`);
    }
  };

  const hasChildren = isRoot && node.children.length > 0;
  const isCollapsed = collapsed.has(node.id);

  return (
    <div>
      <div
        className={cn(
          "group flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-sm transition-colors hover:bg-secondary/60",
          selected && "bg-primary/15 text-primary",
        )}
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        onClick={handleSelect}
        data-testid={`tag-tree-item-${node.id}`}
        data-depth={depth}
      >
        {/* 折叠 chevron（仅一级有 children） */}
        {isRoot ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCollapsed((s) => {
                const n = new Set(s);
                if (n.has(node.id)) n.delete(node.id);
                else n.add(node.id);
                return n;
              });
            }}
            className="flex h-4 w-4 items-center justify-center text-muted-foreground hover:text-foreground"
            data-testid={`tag-tree-toggle-${node.id}`}
            aria-label={isCollapsed ? "展开" : "折叠"}
          >
            {hasChildren ? (
              isCollapsed ? (
                <ChevronRight className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )
            ) : null}
          </button>
        ) : (
          <span className="h-4 w-4" />
        )}

        {/* v2.19.0：emoji 图标（无图标时默认 Bookmark 书签，不再留空） */}
        {node.icon ? (
          <span className="text-sm leading-none" aria-hidden>
            {node.icon}
          </span>
        ) : (
          <Bookmark
            className="h-3 w-3 flex-shrink-0 text-muted-foreground"
            aria-hidden
            data-testid={`tag-tree-default-icon-${node.id}`}
          />
        )}

        {/* 名称 */}
        <span className="truncate font-medium" data-testid={`tag-tree-name-${node.id}`}>
          {node.name}
        </span>

        {/* 置顶标记（名称后、颜色前） */}
        {node.pinned > 0 && (
          <Pin className="h-3 w-3 flex-shrink-0 text-amber-500" aria-label="置顶" />
        )}

        {/* v2.19.0：颜色圆点 + 任务数组合，ml-auto 推到行尾
            - 未 hover：[chevron][emoji][name][pin] ............ [color-dot][count]
            - hover：[chevron][emoji][name][pin] ............ [color-dot][count] [+][⋯]
            操作区在颜色/数量右侧，避免 hover 时把颜色/数量挤到中间 */}
        <div className="ml-auto flex items-center gap-1">
          {/* 标签颜色圆点 */}
          <span
            className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
            style={{ backgroundColor: node.color }}
            aria-hidden
            data-testid={`tag-tree-color-${node.id}`}
          />
          {/* 任务数徽标（仅 >0 时显示，避免冗余）
              v2.18.2：一级标签显示的是聚合值（自身 + 所有子标签总和）
              始终显示（非 hover），便于一眼看清各标签任务量 */}
          {node.task_count != null && node.task_count > 0 && (
            <span
              className="flex-shrink-0 rounded-full bg-primary/15 px-1.5 text-[10px] font-medium text-primary"
              data-testid={`tag-tree-task-count-${node.id}`}
              title={`${node.task_count} 个未完成任务`}
              onClick={(e) => e.stopPropagation()}
            >
              {node.task_count}
            </span>
          )}
        </div>

        {/* 右侧操作区（hover 显示；位于颜色/数量右侧，无 ml-auto） */}
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          {/* + 添加子标签（仅一级） */}
          {isRoot && onAddChild && (
            <Button
              size="icon"
              variant="ghost"
              className="h-5 w-5"
              onClick={(e) => {
                e.stopPropagation();
                onAddChild(node);
              }}
              title="添加子标签"
              data-testid={`tag-tree-add-child-${node.id}`}
            >
              <Plus className="h-3 w-3" />
            </Button>
          )}

          {/* ⋯ 菜单 */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                className="h-5 w-5"
                onClick={(e) => e.stopPropagation()}
                title="更多"
                data-testid={`tag-tree-menu-${node.id}`}
              >
                <MoreHorizontal className="h-3 w-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" data-testid={`tag-tree-menu-content-${node.id}`}>
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                  onEdit?.(node);
                }}
                data-testid={`tag-tree-edit-${node.id}`}
              >
                <Pencil className="h-3.5 w-3.5" />
                编辑
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={async (e) => {
                  e.preventDefault();
                  try {
                    await setPinned.mutateAsync({ id: node.id, pinned: node.pinned === 0 });
                    toast.success(node.pinned > 0 ? "已取消置顶" : "已置顶");
                  } catch (err) {
                    toast.error(`操作失败：${err}`);
                  }
                }}
                data-testid={`tag-tree-pin-${node.id}`}
              >
                <Pin className="h-3.5 w-3.5" />
                {node.pinned > 0 ? "取消置顶" : "置顶"}
              </DropdownMenuItem>
              {isRoot && onAddChild && (
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    onAddChild(node);
                  }}
                  data-testid={`tag-tree-menu-add-child-${node.id}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加子标签
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={async (e) => {
                  e.preventDefault();
                  await handleDelete();
                }}
                className="text-destructive focus:text-destructive"
                data-testid={`tag-tree-delete-${node.id}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 子标签列表 */}
      {isRoot && !isCollapsed && node.children.length > 0 && (
        <div className="mt-0.5">
          {node.children.map((child) => (
            <TagTreeItem
              key={child.id}
              node={child}
              onAddChild={onAddChild}
              onEdit={onEdit}
              depth={1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
