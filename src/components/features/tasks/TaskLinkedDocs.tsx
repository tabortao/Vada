/** 任务详情「关联文档」（v2.29.0）：任务 → 文档完整要求 */

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Check, FileText, Link2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  useLinkDocTask,
  useProjectDocs,
  useTaskDocLinks,
  useUnlinkDocTask,
} from "@/hooks/useProjectDocs";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Task } from "@/types/task";

export function TaskLinkedDocs({ task }: { task: Task }) {
  const projectId = task.project_id;
  const navigate = useNavigate();
  const { data: linked = [] } = useTaskDocLinks(task.id);
  const { data: docs = [] } = useProjectDocs(projectId ?? undefined);
  const unlink = useUnlinkDocTask();
  const [dialogOpen, setDialogOpen] = useState(false);

  if (!projectId) return null;

  return (
    <div className="space-y-1.5" data-testid="task-linked-docs">
      <div className="flex items-center gap-1">
        <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          <BookOpen className="h-3 w-3" />
          关联文档（{linked.length}）
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
          onClick={() => setDialogOpen(true)}
          data-testid="task-linked-docs-open"
        >
          <Link2 className="mr-1 h-3 w-3" />
          管理
        </Button>
      </div>

      {linked.length === 0 ? (
        <div
          className="rounded-md border border-dashed border-border p-3 text-[11px] text-muted-foreground"
          data-testid="task-linked-docs-empty"
        >
          还没有关联文档。关联「验收条件」等页面后，可直接查看完整要求。
        </div>
      ) : (
        <div className="rounded-md border border-border" data-testid="task-linked-docs-list">
          {linked.map((doc) => (
            <div
              key={doc.doc_id}
              className="group flex items-center gap-1.5 border-b border-border px-2 py-1.5 text-xs last:border-b-0"
              data-testid={`task-linked-doc-${doc.doc_id}`}
            >
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                onClick={() =>
                  navigate(`/projects/${projectId}?tab=docs&doc=${doc.doc_id}`)
                }
                title="打开项目文档页面"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{doc.title}</span>
                <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
                  {formatDateTime(doc.updated_at)}
                </span>
              </button>
              <button
                type="button"
                className="rounded p-0.5 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100"
                title="取消关联"
                onClick={() => unlink.mutate({ doc_id: doc.doc_id, task_id: task.id })}
                data-testid={`task-linked-doc-unlink-${doc.doc_id}`}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <TaskDocLinkDialog
        taskId={task.id}
        docs={docs.map((d) => ({ id: d.id, title: d.title }))}
        linkedIds={linked.map((l) => l.doc_id)}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </div>
  );
}

function TaskDocLinkDialog({
  taskId,
  docs,
  linkedIds,
  open,
  onOpenChange,
}: {
  taskId: string;
  docs: { id: string; title: string }[];
  linkedIds: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const link = useLinkDocTask();
  const unlink = useUnlinkDocTask();
  const linkedSet = useMemo(() => new Set(linkedIds), [linkedIds]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? docs.filter((d) => d.title.toLowerCase().includes(q)) : docs;
  }, [docs, query]);

  const toggle = async (docId: string) => {
    setPendingId(docId);
    try {
      if (linkedSet.has(docId)) {
        await unlink.mutateAsync({ doc_id: docId, task_id: taskId });
      } else {
        await link.mutateAsync({ doc_id: docId, task_id: taskId });
      }
    } catch {
      // mutation 错误状态即可反馈，保持对话框可继续操作
    } finally {
      setPendingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="task-doc-link-dialog">
        <DialogHeader>
          <DialogTitle className="text-base">关联项目文档</DialogTitle>
          <DialogDescription className="text-xs">
            勾选后立即生效。点击文档会跳转到「项目 → 项目文档」并打开对应页面。
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索文档…"
            className="h-8 pl-7 text-xs"
            data-testid="task-doc-link-search"
          />
        </div>
        <div className="max-h-[45vh] overflow-y-auto rounded-md border border-border">
          {filtered.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              该项目还没有文档，先在「项目文档」中创建吧
            </div>
          ) : (
            filtered.map((doc) => {
              const linked = linkedSet.has(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => void toggle(doc.id)}
                  disabled={pendingId === doc.id}
                  className={cn(
                    "flex w-full items-center gap-2 border-b border-border px-2.5 py-2 text-left text-xs last:border-b-0 hover:bg-secondary/40",
                    pendingId === doc.id && "opacity-60",
                  )}
                  data-testid={`task-doc-toggle-${doc.id}`}
                  aria-pressed={linked}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                      linked ? "border-primary bg-primary text-primary-foreground" : "border-border",
                    )}
                  >
                    {linked && <Check className="h-3 w-3" />}
                  </span>
                  <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{doc.title}</span>
                </button>
              );
            })
          )}
        </div>
        <div className="flex justify-end">
          <Button size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            完成
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
