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
 * v2.20.0 移除一级标签行尾的独立 + 按钮（与下拉菜单「添加子标签」项重复），
 * 改由菜单触发添加子标签。hover 操作区仅保留「⋯」菜单按钮。
 *
 * v2.20.0 拖拽排序（@dnd-kit）：
 * - `draggable` prop 控制是否启用拖拽（一级和二级都传 true）
 * - 拖拽手柄（GripVertical）位于 chevron 左侧，hover 时显示
 * - 一级标签的 DndContext 由父组件 TasksSecondaryPanel 包裹（root 之间排序）
 * - 二级标签的 DndContext 在本组件内部包裹（同父下 children 之间排序）
 * - 仅同层级内排序，不涉及父子关系变更
 *
 * v2.22.0 任务数与菜单重合（用户原话"任务数需要与标签菜单重合，默认显示任务数，鼠标指过去后显示三个点的菜单"）：
 * - 任务数和 ⋯ 菜单放在同一个 relative 容器内（w-7 固定宽度列）
 * - 默认显示任务数，hover tag-tree-item 或菜单打开时切换为菜单
 * - 用 menuOpen state 控制：DropdownMenu 打开时即使鼠标离开 tag-tree-item 也保持显示
 * - pointer-events-none/auto 切换避免隐藏元素误触
 * - 颜色圆点列（w-3）保持不变，竖向对齐不受影响
 *
 * 菜单项：
 * - 一级：编辑 / 置顶 / 添加子标签 / 删除
 * - 二级：编辑 / 置顶 / 删除
 *
 * 选中态：`?tag=<id>` URL 参数
 */

import { useState, useRef, useEffect } from "react";
import { ChevronDown, ChevronRight, MoreHorizontal, Plus, Pin, Trash2, Pencil, Bookmark, GripVertical } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useSetTagPinned, useDeleteTag, useReorderTags } from "@/hooks/useTags";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import type { TagNode } from "@/lib/tags";
import { computeTagReorderItems } from "@/lib/tagReorder";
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
  /** v2.20.0：是否启用拖拽排序（一级和二级都传 true；默认 false 向后兼容） */
  draggable?: boolean;
}

export function TagTreeItem({ node, onAddChild, onEdit, depth = 0, draggable = false }: Props) {
  const [searchParams, setSearchParams] = useSearchParams();
  const selected = searchParams.get("tag") === node.id;
  const isRoot = depth === 0;
  // v2.22.0：菜单打开状态 — 用于控制任务数/菜单重合显示
  // - 默认显示任务数，hover 或菜单打开时切换为菜单
  // - 菜单打开时即使鼠标离开 tag-tree-item 也保持显示（避免 DropdownMenu 关闭）
  const [menuOpen, setMenuOpen] = useState(false);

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

  // v2.20.0：拖拽排序（@dnd-kit/useSortable）
  // - disabled 控制是否可拖（draggable=false 时禁用，但 hook 仍需顶层调用）
  // - 一级标签的 DndContext 在父组件 TasksSecondaryPanel；二级标签的 DndContext 在本组件子标签列表外层
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: node.id, disabled: !draggable });

  // 子标签拖拽：仅一级标签且有 children 时启用（同父下 children 之间排序）
  const reorderTags = useReorderTags();
  const childSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );
  const handleChildDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = node.children.findIndex((c) => c.id === active.id);
    const newIndex = node.children.findIndex((c) => c.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const items = computeTagReorderItems(oldIndex, newIndex, node.children);
    reorderTags.mutate(items);
  };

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
        ref={draggable ? setNodeRef : undefined}
        className={cn(
          "group flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-sm transition-colors hover:bg-secondary/60",
          selected && "bg-primary/15 text-primary",
          isDragging && "opacity-50",
        )}
        style={{
          paddingLeft: `${8 + depth * 12}px`,
          ...(draggable
            ? {
                transform: CSS.Transform.toString(transform),
                transition,
              }
            : {}),
        }}
        onClick={handleSelect}
        data-testid={`tag-tree-item-${node.id}`}
        data-depth={depth}
      >
        {/* v2.20.0：拖拽手柄（仅 draggable 时渲染；hover 显示；位于 chevron 左侧）
            - GripVertical 图标 + listeners 挂载拖拽事件
            - stopPropagation 避免触发标签选中
            - opacity-0 group-hover:opacity-100 实现 hover 显示 */}
        {draggable && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="flex h-4 w-3 flex-shrink-0 cursor-grab items-center justify-center text-muted-foreground/40 opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100 active:cursor-grabbing"
            data-testid={`tag-tree-drag-handle-${node.id}`}
            aria-label="拖拽排序"
            onClick={(e) => e.stopPropagation()}
          >
            <GripVertical className="h-3 w-3" />
          </button>
        )}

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

        {/* v2.38.1：自定义 Emoji + 名称融进颜色微胶囊（保留用户 Emoji 编辑能力） */}
        <span
          className={cn(
            "flex min-w-0 items-center gap-1.5 rounded-full px-1.5 py-0.5",
            selected ? "bg-primary/15" : "",
          )}
          style={
            selected
              ? undefined
              : {
                  backgroundColor: `color-mix(in srgb, ${node.color} 14%, transparent)`,
                }
          }
        >
          {/* Emoji 固定宽度居中槽：不同 Emoji 宽度混排也保持竖向对齐 */}
          <span
            className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md bg-background/60 text-sm leading-none"
            aria-hidden
          >
            {node.icon ? (
              node.icon
            ) : (
              <Bookmark
                className="h-3 w-3 text-muted-foreground"
                data-testid={`tag-tree-default-icon-${node.id}`}
              />
            )}
          </span>
          <span className="truncate font-medium" data-testid={`tag-tree-name-${node.id}`}>
            {node.name}
          </span>
          {/* 颜色不再孤立飘在最右，改为融进胶囊的微型色点 */}
          <span
            className="h-1.5 w-1.5 flex-shrink-0 rounded-full opacity-80"
            style={{ backgroundColor: node.color }}
            aria-hidden
            data-testid={`tag-tree-color-${node.id}`}
          />
        </span>

        {/* 置顶标记（主色 token） */}
        {node.pinned > 0 && (
          <Pin className="h-3 w-3 flex-shrink-0 text-primary" aria-label="置顶" />
        )}

        {/* v2.38.1：移除右侧孤立颜色圆点列，任务数/菜单列右对齐即可 */}
        <span className="ml-auto" />
        {/* v2.22.0：任务数 + 菜单重合列 — relative 容器，两者 absolute right-0
            - 任务数：默认 opacity-100，group-hover/menuOpen 时 opacity-0 + pointer-events-none
            - 菜单：默认 opacity-0 + pointer-events-none，group-hover/menuOpen 时 opacity-100
            - menuOpen 状态保证 DropdownMenu 打开时鼠标离开 tag-tree-item 菜单不消失 */}
        <div className="relative flex h-5 w-7 flex-shrink-0 items-center justify-end">
          {/* 任务数徽标 — 默认显示，hover/菜单打开时隐藏
              v2.18.2：一级标签显示的是聚合值（自身 + 所有子标签总和）
              v2.21.0：容器固定 w-7 右对齐，数字位数不同也对齐 */}
          <span
            className={cn(
              "absolute right-0 flex items-center justify-end transition-opacity duration-150",
              menuOpen
                ? "pointer-events-none opacity-0"
                : "opacity-100 group-hover:pointer-events-none group-hover:opacity-0",
            )}
            onClick={(e) => e.stopPropagation()}
          >
            {node.task_count != null && node.task_count > 0 && (
              <span
                className="rounded-full bg-primary/15 px-1.5 text-[10px] font-medium tabular-nums text-primary"
                data-testid={`tag-tree-task-count-${node.id}`}
                title={`${node.task_count} 个未完成任务`}
              >
                {node.task_count}
              </span>
            )}
          </span>

          {/* ⋯ 菜单 — 默认隐藏，hover/菜单打开时显示
              v2.20.0：移除独立的 + 按钮（与菜单「添加子标签」项重复），仅保留 ⋯ 菜单
              v2.22.0：菜单与任务数重合，共享同一位置 */}
          <div
            className={cn(
              "absolute right-0 flex items-center transition-opacity duration-150",
              menuOpen
                ? "opacity-100"
                : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100",
            )}
          >
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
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
      </div>

      {/* 子标签列表 — v2.20.0：draggable 时包独立 DndContext（仅同父下 children 之间排序）
          - 每个 root 一个独立 DndContext，保证不同 root 的 children 互不干扰
          - children 之间排序通过 handleChildDragEnd 调用 useReorderTags */}
      {isRoot && !isCollapsed && node.children.length > 0 && (
        <div className="mt-0.5">
          {draggable ? (
            <DndContext sensors={childSensors} onDragEnd={handleChildDragEnd}>
              <SortableContext
                items={node.children.map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                {node.children.map((child) => (
                  <TagTreeItem
                    key={child.id}
                    node={child}
                    onAddChild={onAddChild}
                    onEdit={onEdit}
                    depth={1}
                    draggable
                  />
                ))}
              </SortableContext>
            </DndContext>
          ) : (
            node.children.map((child) => (
              <TagTreeItem
                key={child.id}
                node={child}
                onAddChild={onAddChild}
                onEdit={onEdit}
                depth={1}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}
