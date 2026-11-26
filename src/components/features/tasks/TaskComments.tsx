/**
 * 任务评论（v2.30.0）
 *
 * - 位于任务详情「工作区」Tab 的专注启动器下方
 * - 列表按旧 → 新展示；超过 3 条时默认只显示最新 3 条，可点击「显示更多」展开
 * - 支持删除单条评论；输入框 + 发表按钮，支持 Ctrl / Cmd + Enter 快捷提交
 */
import { useCallback, useState } from "react";
import { ChevronDown, MessageSquare, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import { useCreateTaskComment, useDeleteTaskComment, useTaskComments } from "@/hooks/useTaskComments";
import type { TaskComment } from "@/types/taskComment";

interface Props {
  taskId: string;
}

/** 折叠时保留的最新评论数 */
const VISIBLE_LIMIT = 3;

export function TaskComments({ taskId }: Props) {
  const { data: comments = [], isLoading } = useTaskComments(taskId);
  const createComment = useCreateTaskComment();
  const deleteComment = useDeleteTaskComment();
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);

  const handleSubmit = useCallback(() => {
    const content = draft.trim();
    if (!content || createComment.isPending) return;
    createComment.mutate(
      { task_id: taskId, content },
      {
        onSuccess: () => setDraft(""),
        onError: (e) => toast.error(`评论发送失败：${errorText(e)}`),
      },
    );
  }, [draft, taskId, createComment]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit],
  );

  const handleDelete = useCallback(
    (id: string) => {
      deleteComment.mutate(
        { id, taskId },
        {
          onSuccess: () => toast.success("评论已删除"),
          onError: (e) => toast.error(`评论删除失败：${errorText(e)}`),
        },
      );
    },
    [deleteComment, taskId],
  );

  const hiddenCount = Math.max(0, comments.length - VISIBLE_LIMIT);

  return (
    <div
      className="rounded-lg border border-border bg-card p-3"
      data-testid="task-comments"
    >
      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <MessageSquare className="h-3 w-3" />
        评论{comments.length > 0 ? `（${comments.length}）` : ""}
      </div>

      <CommentsList
        comments={comments}
        isLoading={isLoading}
        expanded={expanded}
        hiddenCount={hiddenCount}
        onExpand={() => setExpanded(true)}
        onDelete={handleDelete}
      />

      <div className="space-y-1.5">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="写下评论…（Ctrl + Enter 发送）"
          rows={2}
          className="min-h-[56px] resize-y text-xs"
          data-testid="task-comment-input"
        />
        <div className="flex justify-end">
          <Button
            size="sm"
            className="h-7 text-xs"
            onClick={handleSubmit}
            disabled={!draft.trim() || createComment.isPending}
            data-testid="task-comment-submit"
          >
            <Send className="mr-1 h-3 w-3" />
            发表评论
          </Button>
        </div>
      </div>
    </div>
  );
}

/** 评论列表：加载态 / 空状态 / 折叠 + 显示更多 */
function CommentsList({
  comments,
  isLoading,
  expanded,
  hiddenCount,
  onExpand,
  onDelete,
}: {
  comments: TaskComment[];
  isLoading: boolean;
  expanded: boolean;
  hiddenCount: number;
  onExpand: () => void;
  onDelete: (id: string) => void;
}) {
  if (isLoading) {
    return (
      <p className="py-2 text-center text-xs text-muted-foreground">
        加载评论…
      </p>
    );
  }
  if (comments.length === 0) {
    return (
      <p
        className="py-2 text-center text-xs text-muted-foreground"
        data-testid="task-comments-empty"
      >
        暂无评论，写下第一条吧
      </p>
    );
  }

  const visible =
    expanded || hiddenCount === 0 ? comments : comments.slice(-VISIBLE_LIMIT);

  return (
    <>
      {hiddenCount > 0 && !expanded && (
        <Button
          variant="ghost"
          size="sm"
          className="mb-1.5 h-7 w-full text-xs text-muted-foreground"
          onClick={onExpand}
          data-testid="task-comments-show-more"
        >
          <ChevronDown className="mr-1 h-3 w-3" />
          显示更多（{hiddenCount} 条）
        </Button>
      )}
      <ul className="mb-2 space-y-1.5" data-testid="task-comments-list">
        {visible.map((comment) => (
          <CommentItem
            key={comment.id}
            comment={comment}
            onDelete={onDelete}
          />
        ))}
      </ul>
    </>
  );
}

/** 单条评论：内容 + 时间 + 删除按钮（悬停显示） */
function CommentItem({
  comment,
  onDelete,
}: {
  comment: TaskComment;
  onDelete: (id: string) => void;
}) {
  return (
    <li
      className="group rounded-md border border-border bg-muted/30 p-2"
      data-testid="task-comment-item"
    >
      <p className="whitespace-pre-wrap break-words text-xs">
        {comment.content}
      </p>
      <div className="mt-1 flex items-center justify-between">
        <span className="text-[10px] text-muted-foreground">
          {formatDateTime(comment.created_at)}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5 text-destructive opacity-0 transition-opacity hover:bg-destructive/10 hover:opacity-100 group-hover:opacity-100"
          onClick={() => onDelete(comment.id)}
          title="删除评论"
          data-testid={`task-comment-delete-${comment.id}`}
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </li>
  );
}

function errorText(e: unknown): string {
  return errorMessage(e);
}
