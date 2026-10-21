/** 项目文档目录树（v2.29.0）：层级展开 / 选中 / 同级排序 / 增删 */

import { ChevronDown, ChevronRight, ChevronsDown, ChevronsUp, FileText, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { siblingIds, type DocTreeNode } from "@/lib/projectDocTree";
import type { ProjectDocSummary } from "@/types/projectDoc";

interface Props {
  docs: ProjectDocSummary[];
  activeId: string | null;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onDelete: (doc: ProjectDocSummary) => void;
  onMove: (doc: ProjectDocSummary, direction: -1 | 1) => void;
}

interface TreeProps extends Props {
  nodes: DocTreeNode[];
}

export function DocTree(props: TreeProps) {
  if (props.nodes.length === 0) {
    return (
      <div className="px-3 py-6 text-center text-[11px] text-muted-foreground" data-testid="doc-tree-empty">
        暂无页面
      </div>
    );
  }
  return (
    <div className="space-y-0.5" data-testid="doc-tree">
      {props.nodes.map((node) => (
        <DocTreeItem key={node.doc.id} node={node} depth={0} {...props} />
      ))}
    </div>
  );
}

function DocTreeItem({
  node,
  depth,
  docs,
  activeId,
  expanded,
  onToggle,
  onSelect,
  onAddChild,
  onDelete,
  onMove,
}: Props & { node: DocTreeNode; depth: number }) {
  const doc = node.doc;
  const hasChildren = node.children.length > 0;
  const isOpen = expanded.has(doc.id);
  const active = activeId === doc.id;
  const siblings = siblingIds(docs, doc.parent_id ?? null);
  const index = siblings.indexOf(doc.id);
  const canUp = index > 0;
  const canDown = index >= 0 && index < siblings.length - 1;

  return (
    <div>
      <div
        className={cn(
          "group flex items-center gap-0.5 rounded-md pr-1 transition-colors",
          active ? "bg-primary/10 text-primary" : "hover:bg-secondary/50",
        )}
        data-testid={`doc-tree-item-${doc.id}`}
        data-active={active ? "true" : undefined}
      >
        <button
          type="button"
          onClick={() => onToggle(doc.id)}
          className="flex h-7 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
          style={{ marginLeft: depth * 10 }}
          title={hasChildren ? (isOpen ? "折叠" : "展开") : undefined}
          aria-label={hasChildren ? (isOpen ? "折叠" : "展开") : undefined}
          data-testid={`doc-tree-toggle-${doc.id}`}
        >
          {hasChildren ? (
            isOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )
          ) : (
            <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
          )}
        </button>
        <button
          type="button"
          onClick={() => onSelect(doc.id)}
          className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs"
          title={doc.title}
          data-testid={`doc-tree-select-${doc.id}`}
        >
          <FileText className="h-3.5 w-3.5 shrink-0 opacity-70" />
          <span className="truncate">{doc.title}</span>
        </button>
        <div
          className={cn(
            "flex shrink-0 items-center gap-0.5",
            active ? "flex" : "hidden group-hover:flex",
          )}
        >
          <IconAction
            title="上移"
            disabled={!canUp}
            onClick={() => onMove(doc, -1)}
            testId={`doc-tree-up-${doc.id}`}
          >
            <ChevronsUp className="h-3 w-3" />
          </IconAction>
          <IconAction
            title="下移"
            disabled={!canDown}
            onClick={() => onMove(doc, 1)}
            testId={`doc-tree-down-${doc.id}`}
          >
            <ChevronsDown className="h-3 w-3" />
          </IconAction>
          <IconAction
            title="新建子页面"
            onClick={() => onAddChild(doc.id)}
            testId={`doc-tree-add-child-${doc.id}`}
          >
            <Plus className="h-3 w-3" />
          </IconAction>
          <IconAction
            title="删除页面"
            onClick={() => onDelete(doc)}
            testId={`doc-tree-delete-${doc.id}`}
            danger
          >
            <Trash2 className="h-3 w-3" />
          </IconAction>
        </div>
      </div>
      {hasChildren && isOpen && (
        <div className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <DocTreeItem
              key={child.doc.id}
              node={child}
              depth={depth + 1}
              docs={docs}
              activeId={activeId}
              expanded={expanded}
              onToggle={onToggle}
              onSelect={onSelect}
              onAddChild={onAddChild}
              onDelete={onDelete}
              onMove={onMove}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function IconAction({
  title,
  disabled,
  danger,
  onClick,
  testId,
  children,
}: {
  title: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn(
        "h-5 w-5",
        danger && "text-muted-foreground hover:text-destructive",
      )}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      disabled={disabled}
      title={title}
      data-testid={testId}
    >
      {children}
    </Button>
  );
}
