/**
 * TaskProgressPanel 任务进展（v2.30.7）
 *
 * 位置：任务详情「工作区」Tab，评论区上方。
 *
 * 结构（与用户截图对齐）：
 * 1. **活动时间线**：标题 + 副标题「这条任务经历过什么」+ 条数；下方按新 → 旧列出进展记录
 *    - 每条进展右侧显示写下时的进度（如「60%」，v2.30.7 二次迭代）
 *    - 悬停条目显示「编辑 / 删除」图标
 *    - 编辑：原地输入框，Enter 保存 / Esc 取消
 * 2. **进度**：滑杆 + 可编辑数字 + `%`（0-100）
 *    - 拖动时只更新本地；松手 / 失焦 / 数字回车时通过 `task_update` 持久化
 *    - 进度取值统一走 `@/lib/taskProgress`，与时间轴条形百分比严格一致（已完成 = 100%）
 *    - **进度到 100% 时自动把任务标记为已完成**（已完成任务不重复触发）
 * 3. **记录一条进展（回车保存）**：输入框 + 右侧发送图标；回车或点击保存
 *    - 保存成功后清空输入框；若进度与服务器不一致，一并持久化进度
 *
 * 数据：`task_progress_logs` 表（IPC `task_progress_log_*`），进度存于 `tasks.progress`。
 */
import { useCallback, useEffect, useState } from "react";
import { Check, Pencil, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { clampTaskProgress, resolveTaskProgress } from "@/lib/taskProgress";
import { useSetTaskStatus, useUpdateTask } from "@/hooks/useTasks";
import {
  useCreateTaskProgressLog,
  useDeleteTaskProgressLog,
  useTaskProgressLogs,
  useUpdateTaskProgressLog,
} from "@/hooks/useTaskProgressLogs";
import type { Task } from "@/types/task";
import type { TaskProgressLog } from "@/types/taskProgressLog";

interface Props {
  task: Task;
}

export function TaskProgressPanel({ task }: Props) {
  const { data: logs = [], isLoading } = useTaskProgressLogs(task.id);
  const createLog = useCreateTaskProgressLog();
  const updateLog = useUpdateTaskProgressLog(task.id);
  const deleteLog = useDeleteTaskProgressLog(task.id);
  const updateTask = useUpdateTask();
  // v2.30.7 二次迭代：进度到 100% 时自动把任务标记为已完成
  const setStatus = useSetTaskStatus();

  // 已完成任务：进度固定 100%，不允许再手动调整（与时间轴条形取值一致）
  const isDone = task.status === "done";

  const [progress, setProgress] = useState<number>(() =>
    resolveTaskProgress(task.progress, isDone),
  );
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState("");

  // 服务器进度 / 状态变化（如完成、重开、其他视图修改）时同步本地
  useEffect(() => {
    setProgress(resolveTaskProgress(task.progress, isDone));
  }, [task.progress, isDone]);

  /** 进度到 100% 即视为完成：自动把任务状态置为已完成（已完成的任务不重复触发） */
  const completeIfFull = useCallback(
    (value: number) => {
      if (value >= 100 && !isDone) {
        setStatus.mutate({ id: task.id, status: "done" });
      }
    },
    [isDone, task.id, setStatus],
  );

  /** 持久化进度（松手 / 失焦 / 数字回车时调用） */
  const persistProgress = useCallback(
    (value: number) => {
      const next = clampTaskProgress(value);
      setProgress(next);
      if (next !== clampTaskProgress(task.progress ?? 0)) {
        updateTask.mutate({ id: task.id, input: { progress: next } });
      }
      completeIfFull(next);
    },
    [task.id, task.progress, updateTask, completeIfFull],
  );

  /** 保存一条进展（回车 / 点击发送图标） */
  const handleSubmit = useCallback(() => {
    const content = draft.trim();
    if (!content || createLog.isPending) return;
    createLog.mutate(
      // 进展条目会快照当前进度：活动时间线里能看到「这条进展写到 60%」
      { task_id: task.id, content, progress },
      {
        onSuccess: () => {
          setDraft("");
          // 记录进展时若进度已调整，一并保存，避免用户忘记松手
          if (progress !== clampTaskProgress(task.progress ?? 0)) {
            updateTask.mutate({ id: task.id, input: { progress } });
          }
          // 进度已到 100% 时同样自动完成任务
          completeIfFull(progress);
        },
        onError: (e) => toast.error(`进展保存失败：${errorText(e)}`),
      },
    );
  }, [draft, createLog, task.id, task.progress, progress, updateTask, completeIfFull]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit],
  );

  /** 开始编辑一条进展 */
  const startEdit = useCallback((log: TaskProgressLog) => {
    setEditingId(log.id);
    setEditingDraft(log.content);
  }, []);

  /** 保存编辑（空内容视为放弃） */
  const saveEdit = useCallback(() => {
    if (!editingId) return;
    const content = editingDraft.trim();
    if (!content) {
      setEditingId(null);
      return;
    }
    updateLog.mutate(
      { id: editingId, content },
      {
        onSuccess: () => setEditingId(null),
        onError: (e) => toast.error(`进展修改失败：${errorText(e)}`),
      },
    );
  }, [editingId, editingDraft, updateLog]);

  const handleDelete = useCallback(
    (id: string) => {
      deleteLog.mutate(id, {
        onSuccess: () => toast.success("进展已删除"),
        onError: (e) => toast.error(`进展删除失败：${errorText(e)}`),
      });
    },
    [deleteLog],
  );

  return (
    <div className="rounded-lg border border-border bg-card p-3" data-testid="task-progress-panel">
      {/* 活动时间线标题 */}
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            活动时间线
          </div>
          <p className="text-[10px] text-muted-foreground">这条任务经历过什么</p>
        </div>
        {logs.length > 0 && (
          <span className="text-[10px] text-muted-foreground" data-testid="task-progress-count">
            {logs.length} 条
          </span>
        )}
      </div>

      {/* 进展列表（新 → 旧） */}
      {isLoading ? (
        <p className="py-2 text-center text-xs text-muted-foreground">加载进展…</p>
      ) : logs.length === 0 ? (
        <p
          className="py-2 text-center text-xs text-muted-foreground"
          data-testid="task-progress-empty"
        >
          还没有进展记录，记录今天做了什么吧
        </p>
      ) : (
        <ul className="mb-3 space-y-1.5" data-testid="task-progress-list">
          {logs.map((log) => (
            <li key={log.id} className="flex items-start gap-2" data-testid={`task-progress-item-${log.id}`}>
              <div className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <Pencil className="h-2.5 w-2.5" />
              </div>
              <div className="group min-w-0 flex-1 rounded-md border border-border bg-muted/30 px-2 py-1.5">
                {editingId === log.id ? (
                  <div className="flex items-center gap-1">
                    <Input
                      autoFocus
                      value={editingDraft}
                      onChange={(e) => setEditingDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          saveEdit();
                        } else if (e.key === "Escape") {
                          setEditingId(null);
                        }
                      }}
                      className="h-6 px-1 text-xs"
                      data-testid={`task-progress-edit-input-${log.id}`}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5 text-primary"
                      onClick={saveEdit}
                      title="保存"
                      data-testid={`task-progress-edit-save-${log.id}`}
                    >
                      <Check className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5 text-muted-foreground"
                      onClick={() => setEditingId(null)}
                      title="取消"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <p className="whitespace-pre-wrap break-words text-xs">{log.content}</p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-muted-foreground">
                        {formatDateTime(log.created_at)}
                      </span>
                      <div className="flex items-center gap-1">
                        {/* 该条进展写下时的进度快照：始终可见（不随悬浮显隐） */}
                        <span
                          className="rounded bg-primary/10 px-1 text-[10px] font-medium leading-none text-primary"
                          data-testid={`task-progress-log-percent-${log.id}`}
                        >
                          {clampTaskProgress(log.progress)}%
                        </span>
                        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 text-muted-foreground hover:text-foreground"
                            onClick={() => startEdit(log)}
                            title="编辑进展"
                            data-testid={`task-progress-edit-${log.id}`}
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 text-destructive hover:bg-destructive/10"
                            onClick={() => handleDelete(log.id)}
                            title="删除进展"
                            data-testid={`task-progress-delete-${log.id}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* 进度条 */}
      <div className="space-y-1" data-testid="task-progress-section">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            进度
          </span>
          <div className="flex items-center gap-0.5 text-xs">
            <Input
              type="number"
              min={0}
              max={100}
              value={progress}
              disabled={isDone}
              onChange={(e) => setProgress(clampTaskProgress(Number(e.target.value)))}
              onBlur={(e) => persistProgress(Number(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              className="h-6 w-12 px-1 text-right text-xs"
              data-testid="task-progress-value"
            />
            <span className="text-muted-foreground">%</span>
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={progress}
          disabled={isDone}
          onChange={(e) => setProgress(clampTaskProgress(Number(e.target.value)))}
          onPointerUp={() => persistProgress(progress)}
          onKeyUp={() => persistProgress(progress)}
          onBlur={() => persistProgress(progress)}
          className={cn(
            "h-1.5 w-full accent-primary",
            isDone ? "cursor-not-allowed opacity-60" : "cursor-pointer",
          )}
          aria-label="任务进度"
          data-testid="task-progress-slider"
        />
        {isDone && (
          <p className="text-[10px] text-muted-foreground" data-testid="task-progress-done-hint">
            任务已完成，进度固定为 100%
          </p>
        )}
      </div>

      {/* 记录一条进展 */}
      <div className="mt-2 flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="记录一条进展（回车保存）"
          className="h-8 text-xs"
          data-testid="task-progress-input"
        />
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 flex-shrink-0 text-primary"
          onClick={handleSubmit}
          disabled={!draft.trim() || createLog.isPending}
          title="保存进展"
          data-testid="task-progress-submit"
        >
          <Send className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
