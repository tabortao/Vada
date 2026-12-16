/**
 * 项目文档面板（v2.29.0）
 *
 * 左侧层级目录（新建子页面 / 上移下移 / 删除），右侧 Markdown 编辑器。
 * 文档内容、版本、任务关联都由子组件处理。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, FilePlus2, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { DocEditor } from "@/components/features/projects/DocEditor";
import { DocTree } from "@/components/features/projects/DocTree";
import {
  useCreateProjectDoc,
  useDeleteProjectDoc,
  useProjectDoc,
  useProjectDocs,
  useReorderProjectDocs,
} from "@/hooks/useProjectDocs";
import {
  buildDocTree,
  descendantIds,
  moveSiblingOrder,
  siblingIds,
} from "@/lib/projectDocTree";
import type { ProjectDocSummary } from "@/types/projectDoc";
import type { Task } from "@/types/task";

interface Props {
  projectId: string;
  tasks: Task[];
  selectedDocId: string | null;
  onSelectDoc: (docId: string | null) => void;
  onOpenTask: (taskId: string) => void;
}

export function ProjectDocsPanel({
  projectId,
  tasks,
  selectedDocId,
  onSelectDoc,
  onOpenTask,
}: Props) {
  const { data: docs = [], isLoading } = useProjectDocs(projectId);
  const tree = useMemo(() => buildDocTree(docs), [docs]);
  const activeId = useMemo(() => {
    if (selectedDocId && docs.some((d) => d.id === selectedDocId)) return selectedDocId;
    return tree[0]?.doc.id ?? null;
  }, [selectedDocId, docs, tree]);
  const { data: activeDoc, isLoading: docLoading } = useProjectDoc(activeId);
  const createDoc = useCreateProjectDoc();
  const deleteDoc = useDeleteProjectDoc();
  const reorder = useReorderProjectDocs();
  const confirm = useConfirm();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const initialized = useRef(false);

  // 首次加载后展开所有含子页面的节点
  useEffect(() => {
    if (initialized.current || docs.length === 0) return;
    initialized.current = true;
    const parents = new Set(docs.map((d) => d.parent_id).filter((id): id is string => !!id));
    setExpanded(parents);
  }, [docs]);

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // URL 中带了失效的 ?doc=（页面已删除 / 跨项目）时回退到首个页面
  useEffect(() => {
    if (isLoading || !selectedDocId) return;
    if (docs.some((d) => d.id === selectedDocId)) return;
    onSelectDoc(activeId);
  }, [activeId, docs, isLoading, onSelectDoc, selectedDocId]);

  const handleCreate = async (parentId: string | null) => {
    const doc = await createDoc.mutateAsync({
      project_id: projectId,
      parent_id: parentId,
      title: "",
    });
    if (parentId) {
      setExpanded((prev) => new Set(prev).add(parentId));
    }
    onSelectDoc(doc.id);
  };

  const handleDelete = async (doc: ProjectDocSummary) => {
    const descendants = descendantIds(docs, doc.id);
    const ok = await confirm({
      title: "删除页面",
      description:
        descendants.length > 0
          ? `页面「${doc.title}」包含 ${descendants.length} 个子页面，将一并删除（版本记录与任务关联也会清除）。\n\n此操作不可撤销。`
          : `确定删除页面「${doc.title}」？版本记录与任务关联会一并清除，此操作不可撤销。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    await deleteDoc.mutateAsync(doc.id);
    const removed = new Set([doc.id, ...descendants]);
    if (!activeId || removed.has(activeId)) {
      onSelectDoc(doc.parent_id && !removed.has(doc.parent_id) ? doc.parent_id : null);
    }
  };

  const handleMove = async (doc: ProjectDocSummary, direction: -1 | 1) => {
    const ids = siblingIds(docs, doc.parent_id ?? null);
    const next = moveSiblingOrder(ids, doc.id, direction);
    if (!next) return;
    await reorder.mutateAsync({
      project_id: projectId,
      parent_id: doc.parent_id ?? null,
      ordered_ids: next,
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-border bg-card py-16 text-xs text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        加载项目文档…
      </div>
    );
  }

  if (docs.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center"
        data-testid="project-docs-empty"
      >
        <BookOpen className="h-8 w-8 text-muted-foreground" />
        <div>
          <p className="text-sm font-medium">还没有项目文档</p>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            支持 Markdown、层级目录、版本记录，并可与任务双向关联。
          </p>
        </div>
        <Button size="sm" onClick={() => void handleCreate(null)} data-testid="project-docs-create-first">
          <FilePlus2 className="mr-1 h-3.5 w-3.5" />
          新建第一个页面
        </Button>
      </div>
    );
  }

  return (
    <div
      className="flex h-[calc(100vh-210px)] min-h-[500px] flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm"
      data-testid="project-docs-panel"
    >
      <div className="flex flex-shrink-0 items-center gap-2 border-b border-border/50 px-4 py-2.5">
        <BookOpen className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-medium">项目文档</span>
        <span className="hidden text-[10px] text-muted-foreground sm:inline">
          层级页面 · Markdown · 自动保存 · 版本记录
        </span>
        <Button
          size="sm"
          className="ml-auto h-7 px-2 text-[11px]"
          onClick={() => void handleCreate(null)}
          data-testid="project-docs-create"
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          新建页面
        </Button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[230px_1fr]">
        <aside className="flex min-h-0 flex-col border-b border-border/50 md:border-b-0 md:border-r">
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5" data-testid="project-docs-tree-scroll">
            <DocTree
              nodes={tree}
              docs={docs}
              activeId={activeId}
              expanded={expanded}
              onToggle={toggle}
              onSelect={(id) => onSelectDoc(id)}
              onAddChild={(parentId) => void handleCreate(parentId)}
              onDelete={(doc) => void handleDelete(doc)}
              onMove={(doc, direction) => void handleMove(doc, direction)}
            />
          </div>
          <div className="flex-shrink-0 border-t border-border/40 px-2 py-1.5 text-[10px] text-muted-foreground">
            悬停页面可新建子页 / 排序 / 删除
          </div>
        </aside>

        <section className="flex min-h-0 min-w-0 flex-col overflow-y-auto">
          {docLoading && !activeDoc ? (
            <div className="flex items-center justify-center py-16 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              加载页面…
            </div>
          ) : activeDoc ? (
            <DocEditor key={activeDoc.id} doc={activeDoc} tasks={tasks} onOpenTask={onOpenTask} />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
              选择左侧页面开始编辑
              <Button size="sm" variant="outline" onClick={() => void handleCreate(null)}>
                <Plus className="mr-1 h-3 w-3" />
                新建页面
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
