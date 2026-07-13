/**
 * 子任务列表组件
 *
 * - 顶部输入框 + 回车添加子任务
 * - 每个子任务行：checkbox + 标题 + 闹钟图标 + 删除图标
 * - 闹钟图标点击弹出 ReminderDialog（复用）
 * - 删除时 toast 提示
 * - 已完成子任务显示删除线 + 降低透明度
 */

import { useState, useCallback } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Bell, BellRing, Trash2, ListTodo } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { useSubTasks, useCreateSubTask, useDeleteSubTask, useToggleSubTask } from "@/hooks/useSubTasks";
import { useReminder } from "@/hooks/useReminder";
import { ReminderDialog } from "@/components/features/tasks/ReminderDialog";

interface Props {
  taskId: string;
}

export function SubTaskList({ taskId }: Props) {
  const { data: subTasks = [] } = useSubTasks(taskId);
  const createSubTask = useCreateSubTask();
  const deleteSubTask = useDeleteSubTask();
  const toggleSubTask = useToggleSubTask();

  const [newTitle, setNewTitle] = useState("");
  const [reminderFor, setReminderFor] = useState<{ id: string; title: string } | null>(null);

  /** 添加子任务 */
  const handleAdd = useCallback(() => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    createSubTask.mutate({ task_id: taskId, title: trimmed });
    setNewTitle("");
  }, [newTitle, taskId, createSubTask]);

  /** 键盘回车添加 */
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAdd();
      }
    },
    [handleAdd]
  );

  /** 删除子任务 */
  const handleDelete = useCallback(
    (id: string) => {
      deleteSubTask.mutate({ id, taskId });
      toast.success("子任务已删除");
    },
    [deleteSubTask, taskId]
  );

  return (
    <div className="space-y-1.5" data-testid="subtask-list">
      <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <ListTodo className="h-3 w-3" />
        子任务
      </p>

      {/* 输入框 */}
      <div className="flex items-center gap-1.5">
        <Input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="输入子任务标题，按回车添加"
          className="h-7 text-xs"
          data-testid="subtask-input"
        />
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          onClick={handleAdd}
          disabled={!newTitle.trim() || createSubTask.isPending}
          data-testid="subtask-add-btn"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* 子任务列表 */}
      {subTasks.length === 0 ? (
        <p className="py-2 text-center text-xs text-muted-foreground">
          暂无子任务，输入标题后按回车添加
        </p>
      ) : (
        <ul className="space-y-0.5" data-testid="subtask-items">
          {subTasks.map((st) => (
            <SubTaskRow
              key={st.id}
              subTask={st}
              taskId={taskId}
              onToggle={() => toggleSubTask.mutate(st.id)}
              onDelete={() => handleDelete(st.id)}
              onSetReminder={() => setReminderFor({ id: st.id, title: st.title })}
            />
          ))}
        </ul>
      )}

      {/* 提醒对话框（复用） */}
      {reminderFor && (
        <ReminderDialog
          open={!!reminderFor}
          onOpenChange={(v) => {
            if (!v) setReminderFor(null);
          }}
          task={{ id: taskId, title: reminderFor.title } as import("@/types/task").Task}
          subTaskId={reminderFor.id}
          subTaskTitle={reminderFor.title}
        />
      )}
    </div>
  );
}

/** 单个子任务行 */
function SubTaskRow({
  subTask,
  taskId,
  onToggle,
  onDelete,
  onSetReminder,
}: {
  subTask: import("@/types/sub_task").SubTask;
  taskId: string;
  onToggle: () => void;
  onDelete: () => void;
  onSetReminder: () => void;
}) {
  const { data: reminder } = useReminder(taskId, subTask.id);
  const hasReminder = !!reminder;

  return (
    <li
      className={cn(
        "group flex items-center gap-1.5 rounded-md px-1 py-0.5 transition-colors hover:bg-secondary/30",
        subTask.is_completed && "opacity-60"
      )}
      data-testid="subtask-item"
    >
      {/* Checkbox */}
      <Checkbox
        checked={subTask.is_completed}
        onCheckedChange={onToggle}
        className="h-3.5 w-3.5"
        data-testid="subtask-checkbox"
      />

      {/* 标题 */}
      <span
        className={cn(
          "flex-1 truncate text-xs",
          subTask.is_completed && "line-through text-muted-foreground"
        )}
        data-testid="subtask-title"
      >
        {subTask.title}
      </span>

      {/* 闹钟图标 */}
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 hover:opacity-100"
        onClick={onSetReminder}
        title={hasReminder ? "修改提醒" : "设置提醒"}
        data-testid="subtask-reminder-btn"
      >
        {hasReminder ? (
          <BellRing className="h-3 w-3 text-amber-500" />
        ) : (
          <Bell className="h-3 w-3" />
        )}
      </Button>

      {/* 删除图标 */}
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6 shrink-0 text-destructive opacity-0 group-hover:opacity-100 hover:opacity-100 hover:bg-destructive/10"
        onClick={onDelete}
        title="删除子任务"
        data-testid="subtask-delete-btn"
      >
        <Trash2 className="h-3 w-3" />
      </Button>
    </li>
  );
}