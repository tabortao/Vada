/** 文档侧「关联任务」（v2.29.0）：展示正在推进的工作 + 关联 / 取消关联 */

import { useMemo, useState } from "react";
import { Check, Link2, ListChecks, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDocTasks, useLinkDocTask, useUnlinkDocTask } from "@/hooks/useProjectDocs";
import { useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { cn } from "@/lib/cn";
import type { Task } from "@/types/task";

interface Props {
  docId: string;
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
}

export function DocTaskLinks({ docId, tasks, onOpenTask }: Props) {
  const { data: linked = [] } = useDocTasks(docId);
  const statusOptions = useTaskStatusOptions();
  const statusMap = useMemo(
    () => new Map(statusOptions.map((s) => [s.value, s])),
    [statusOptions],
  );
  const unlink = useUnlinkDocTask();
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="rounded-lg border border-border bg-card p-3" data-testid="doc-task-links">
      <div className="mb-2 flex items-center gap-1.5">
        <ListChecks className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          关联任务（{linked.length}）
        </span>
        <Button
          variant="outline"
          size="sm"
          className="ml-auto h-6 px-2 text-[11px]"
          onClick={() => setDialogOpen(true)}
          data-testid="doc-task-link-open"
        >
          <Link2 className="mr-1 h-3 w-3" />
          关联任务
        </Button>
      </div>

      {linked.length === 0 ? (
        <p className="text-[11px] text-muted-foreground" data-testid="doc-task-links-empty">
          还没有关联任务。把验收条件页面关联到执行任务，任务详情里即可直接打开本页。
        </p>
      ) : (
        <ul className="space-y-0.5">
          {linked.map((item) => {
            const status = statusMap.get(item.status);
            return (
              <li
                key={item.task_id}
                className="group flex items-center gap-2 rounded px-1.5 py-1 hover:bg-secondary/40"
                data-testid={`doc-task-link-${item.task_id}`}
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs"
                  onClick={() => onOpenTask(item.task_id)}
                  title="打开任务详情"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: status?.color ?? "#94A3B8" }}
                  />
                  <span className="truncate">{item.title}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {status?.label ?? item.status}
                  </span>
                </button>
                <button
                  type="button"
                  className="rounded p-0.5 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100"
                  title="取消关联"
                  onClick={() => unlink.mutate({ doc_id: docId, task_id: item.task_id })}
                  data-testid={`doc-task-unlink-${item.task_id}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <DocTaskLinkDialog
        docId={docId}
        tasks={tasks}
        linkedIds={linked.map((l) => l.task_id)}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </div>
  );
}

function DocTaskLinkDialog({
  docId,
  tasks,
  linkedIds,
  open,
  onOpenChange,
}: {
  docId: string;
  tasks: Task[];
  linkedIds: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const statusOptions = useTaskStatusOptions();
  const statusMap = useMemo(
    () => new Map(statusOptions.map((s) => [s.value, s])),
    [statusOptions],
  );
  const link = useLinkDocTask();
  const unlink = useUnlinkDocTask();
  const linkedSet = useMemo(() => new Set(linkedIds), [linkedIds]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) => t.title.toLowerCase().includes(q));
  }, [tasks, query]);

  const toggle = async (taskId: string) => {
    setPendingId(taskId);
    try {
      if (linkedSet.has(taskId)) {
        await unlink.mutateAsync({ doc_id: docId, task_id: taskId });
      } else {
        await link.mutateAsync({ doc_id: docId, task_id: taskId });
      }
    } catch {
      // 错误由 mutation 状态反映；保持对话框可用
    } finally {
      setPendingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="doc-task-link-dialog">
        <DialogHeader>
          <DialogTitle className="text-base">关联执行任务</DialogTitle>
          <DialogDescription className="text-xs">
            勾选任务后立即生效。任务详情页的「关联文档」会显示本页面。
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索任务…"
            className="h-8 pl-7 text-xs"
            data-testid="doc-task-link-search"
          />
        </div>
        <div className="max-h-[45vh] overflow-y-auto rounded-md border border-border">
          {filtered.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">没有匹配的任务</div>
          ) : (
            filtered.map((task) => {
              const linked = linkedSet.has(task.id);
              const status = statusMap.get(task.status);
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => void toggle(task.id)}
                  disabled={pendingId === task.id}
                  className={cn(
                    "flex w-full items-center gap-2 border-b border-border px-2.5 py-2 text-left text-xs last:border-b-0 hover:bg-secondary/40",
                    pendingId === task.id && "opacity-60",
                  )}
                  data-testid={`doc-task-toggle-${task.id}`}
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
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: status?.color ?? "#94A3B8" }}
                  />
                  <span className="min-w-0 flex-1 truncate">{task.title}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {status?.label ?? task.status}
                  </span>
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
