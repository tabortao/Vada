/**
 * 任务台左侧视图切换面板 + 标签树（v2.6.23 T-1076）
 *
 * - 5 个视图项：全部任务 / 今天 / 收件箱 / 本周 / 进行中
 * - 标签分组：一级 + 二级（树形）；右侧 + 全局新建一级
 * - 选中态：?view=xxx 或 ?tag=<id>
 */

import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Inbox, Calendar as CalendarIcon, CalendarDays, ListTodo, PlayCircle, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import type { TaskViewKey } from "@/stores/feature";
import { INBOX_COLOR } from "@/lib/projectColors";
import { useTagTree } from "@/hooks/useTags";
import { TagTreeItem } from "@/components/features/tasks/TagTreeItem";
import { TagManageDialog } from "@/components/features/tags/TagManageDialog";
import type { TagNode } from "@/lib/tags";

const items: { key: TaskViewKey; label: string; icon: typeof ListTodo }[] = [
  { key: "all", label: "全部任务", icon: ListTodo },
  { key: "today", label: "今天", icon: CalendarIcon },
  { key: "inbox", label: "收件箱", icon: Inbox },
  { key: "week", label: "本周", icon: CalendarDays },
  { key: "doing", label: "进行中", icon: PlayCircle },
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
          const Icon = it.icon;
          return (
            <button
              key={it.key}
              onClick={() => setView(it.key)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-secondary",
                view === it.key && "bg-primary/15 text-primary",
              )}
            >
              <Icon className="h-4 w-4" />
              {it.label}
              {it.key === "inbox" && (
                <span
                  className="ml-auto h-2 w-2 flex-shrink-0 rounded-full"
                  style={{ backgroundColor: INBOX_COLOR, border: "1px solid rgba(0,0,0,0.08)" }}
                  aria-label="收件箱颜色"
                />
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
