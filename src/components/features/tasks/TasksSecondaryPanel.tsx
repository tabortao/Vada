/**
 * 任务台左侧视图切换面板 + 标签树（v2.6.23 T-1076）
 *
 * - 5 个视图项：全部任务 / 今天 / 收件箱 / 本周 / 进行中
 * - v2.18.0 底部新增：已完成 / 垃圾桶（学习滴答清单）
 * - 标签分组：一级 + 二级（树形）；右侧 + 全局新建一级
 * - 选中态：?view=xxx 或 ?tag=<id>
 *
 * v2.16.0 T-3064：5 个视图均显示任务数量徽章（来自后端 task_count_by_view）
 * - 5 个数量一次查询，避免 N+1
 * - 5s 轮询 + invalidate on task mutation
 * - v2.18.0：扩展为 7 视图（加 completed / trashed 计数）
 */

import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Inbox, Calendar as CalendarIcon, CalendarDays, ListTodo, PlayCircle, Plus, CheckCheck, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { IconName } from "animal-island-ui";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { cn } from "@/lib/cn";
import type { TaskViewKey } from "@/stores/feature";
import { useTagTree, useReorderTags } from "@/hooks/useTags";
import { useTaskCounts } from "@/hooks/useTasks";
import { TagTreeItem } from "@/components/features/tasks/TagTreeItem";
import { TagManageDialog } from "@/components/features/tags/TagManageDialog";
import { computeTagReorderItems } from "@/lib/tagReorder";
import type { TagNode } from "@/lib/tags";
// v2.28.0 T-3102：动森主题图标包装组件
import { ThemedNavIcon } from "@/components/ui/ThemedNavIcon";

// v2.28.0 T-3102：视图项 + 动森图标映射
// v2.28.3：补全"本周"和"垃圾桶"的动森图标映射
// v2.28.4：去重 — 任务台侧栏 7 项使用 7 个不同图标（variant/critterpedia/shopping/diy/miles/camera/design）
//   - 本周→icon-diy，垃圾桶→icon-design（原和本周重复 icon-diy，现拆分）
const items: { key: TaskViewKey; label: string; icon: LucideIcon; animalIcon?: IconName; countKey: "all" | "today" | "inbox" | "week" | "doing" }[] = [
  { key: "all", label: "全部任务", icon: ListTodo, animalIcon: "icon-variant", countKey: "all" },
  { key: "today", label: "今天", icon: CalendarIcon, animalIcon: "icon-critterpedia", countKey: "today" },
  { key: "inbox", label: "收件箱", icon: Inbox, animalIcon: "icon-shopping", countKey: "inbox" },
  { key: "week", label: "本周", icon: CalendarDays, animalIcon: "icon-diy", countKey: "week" },
  { key: "doing", label: "进行中", icon: PlayCircle, animalIcon: "icon-miles", countKey: "doing" },
];

/** v2.18.0：底部系统视图（已完成 / 垃圾桶），与上方主视图分区分隔
 * v2.18.1：去掉计数徽章（学习滴答清单：已完成/垃圾桶不显示数字） */
const bottomItems: { key: TaskViewKey; label: string; icon: LucideIcon; animalIcon?: IconName }[] = [
  { key: "completed", label: "已完成", icon: CheckCheck, animalIcon: "icon-camera" },
  { key: "trash", label: "垃圾桶", icon: Trash2, animalIcon: "icon-design" },
];

export function TasksSecondaryPanel() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view = (searchParams.get("view") ?? "all") as TaskViewKey;
  const setView = (v: TaskViewKey) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("view", v);
      return next;
    });
  };

  // 标签数据
  const { data: tree = [] } = useTagTree();

  // v2.16.0 T-3064：5 视图任务数量（IPC task_count_by_view）
  // v2.18.0：扩展为 7 视图（加 completed / trashed 计数）
  const { data: counts } = useTaskCounts();

  // 对话框状态
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagNode | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        视图
      </div>
      <div className="flex-1 overflow-y-auto px-2">
        {/* ===== 视图项 ===== */}
        {items.map((it) => {
          // v2.16.0 T-3064：从 counts 取该视图数量
          const count = counts?.[it.countKey] ?? 0;
          return (
            <button
              key={it.key}
              onClick={() => setView(it.key)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-secondary",
                view === it.key && "bg-primary/15 text-primary",
              )}
            >
              <ThemedNavIcon LucideIcon={it.icon} animalIconName={it.animalIcon} size={16} />
              <span className="flex-1 text-left">{it.label}</span>
              {/* v2.16.0 T-3064：数量徽章（0 时隐藏，避免噪音） */}
              {count > 0 && (
                <span
                  className={cn(
                    "ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-medium tabular-nums",
                    view === it.key
                      ? "bg-primary/20 text-primary"
                      : "bg-secondary text-muted-foreground",
                  )}
                  data-testid={`view-count-${it.key}`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}

        {/* ===== 标签分组 ===== */}
        <div className="mt-3 flex items-center px-2 py-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            标签
          </span>
          <button
            type="button"
            onClick={() => {
              setEditingTag(null);
              setDefaultParentId(null);
              setDialogOpen(true);
            }}
            className="ml-auto flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            title="新建标签"
            data-testid="tag-create-root-btn"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 标签树 */}
        <div className="space-y-0.5" data-testid="tag-tree">
          {tree.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground" data-testid="tag-tree-empty">
              暂无标签，点击 + 创建
            </p>
          ) : (
            tree.map((node) => (
              <TagTreeItem
                key={node.id}
                node={node}
                depth={0}
                onAddChild={(parent) => {
                  setEditingTag(null);
                  setDefaultParentId(parent.id);
                  setDialogOpen(true);
                }}
                onEdit={(tag) => {
                  setEditingTag(tag);
                  setDefaultParentId(null);
                  setDialogOpen(true);
                }}
              />
            ))
          )}
        </div>
      </div>

      {/* ===== v2.18.0：底部系统视图（已完成 / 垃圾桶） =====
          v2.18.1：去掉计数徽章（学习滴答清单） */}
      <div className="border-t border-border px-2 py-2" data-testid="bottom-system-views">
        <div className="space-y-0.5">
          {bottomItems.map((it) => {
            return (
              <button
                key={it.key}
                onClick={() => setView(it.key)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-secondary",
                  view === it.key && "bg-primary/15 text-primary",
                )}
                data-testid={`view-btn-${it.key}`}
              >
                <ThemedNavIcon LucideIcon={it.icon} animalIconName={it.animalIcon} size={16} />
                <span className="flex-1 text-left">{it.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 标签管理对话框 */}
      <TagManageDialog
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v);
          if (!v) {
            setEditingTag(null);
            setDefaultParentId(null);
          }
        }}
        initialTag={editingTag}
        defaultParentId={defaultParentId}
      />
    </div>
  );
}
