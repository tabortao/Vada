import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { MoreHorizontal, Calendar, Flag, FolderInput, Trash2 } from "lucide-react";
import {
  formatDate,
  isOverdue,
  PRIORITY_COLORS,
  PRIORITY_LABELS,
} from "@/lib/format";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";

interface Props {
  task: Task;
  projectName?: string;
  onComplete: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (projectId: string | null) => void;
  onOpenDetail?: (taskId: string) => void;
  projects: Project[];
}

export function TaskItem({
  task,
  projectName,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  projects,
}: Props) {
  const isDone = task.status === "done";
  return (
    <div
      className={cn(
        "group flex cursor-pointer items-center gap-3 rounded-md border border-transparent px-2 py-1.5 transition-colors hover:border-border hover:bg-secondary/40",
        isDone && "opacity-60"
      )}
      onClick={() => onOpenDetail?.(task.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpenDetail?.(task.id);
      }}
      role="button"
      tabIndex={0}
      data-testid="task-item"
    >
      {/* 优先级色条 */}
      <div
        className={cn("h-8 w-1 flex-shrink-0 rounded-sm", `priority-p${task.priority}-bar`)}
        title={PRIORITY_LABELS[task.priority]}
      />

      <div onClick={(e) => e.stopPropagation()}>
        <Checkbox checked={isDone} onCheckedChange={onComplete} />
      </div>

      <div className="flex-1 min-w-0">
        <div
          className={cn(
            "truncate text-sm",
            isDone && "line-through text-muted-foreground"
          )}
        >
          {task.title}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          {projectName && (
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {projectName}
            </span>
          )}
          {task.due_date && (
            <span
              className={cn(
                "flex items-center gap-1",
                isOverdue(task.due_date) && !isDone && "text-destructive"
              )}
            >
              <Calendar className="h-3 w-3" />
              {formatDate(task.due_date)}
            </span>
          )}
          {task.priority <= 1 && (
            <Badge variant={task.priority === 0 ? "destructive" : "warning"} className="text-[10px]">
              <Flag className="mr-1 h-2.5 w-2.5" />
              {PRIORITY_LABELS[task.priority]}
            </Badge>
          )}
        </div>
      </div>

      <div onClick={(e) => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>编辑</DropdownMenuItem>
            <DropdownMenuLabel>移动到项目</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onMove(null)}>📥 收件箱</DropdownMenuItem>
            <DropdownMenuSeparator />
            {projects.map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => onMove(p.id)}>
                {p.name}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={onDelete}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 h-3.5 w-3.5" />
              删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
