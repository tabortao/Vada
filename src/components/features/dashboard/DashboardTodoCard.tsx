/**
 * 工作台「今日待办」主栏卡片（v2.37.0 工作台 UI 美化）
 *
 * - 内联快捷录入框：Enter 创建今日待办（due_date 默认当天 18:00）
 * - 任务分层：已逾期（顶部柔和珊瑚红指示）/ 今日计划 两组
 * - 任务行去外框，悬浮显示浅色高亮 + 右侧微操作（打开任务 / 跳转项目，带 Tooltip）
 * - 已完成折叠区：展示今日已完成数量并可跳转任务台已完成视图
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Folder,
  ListTodo,
  Plus,
  SquareArrowOutUpRight,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCompleteTask, useCreateTask } from "@/hooks/useTasks";
import { errorMessage } from "@/lib/errors";
import { formatDate, isOverdue, todayDefaultDueDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { TaskListItem } from "@/types/dashboard";

interface Props {
  todos: TaskListItem[];
  todayDone: number;
  isLoading: boolean;
}

/** 任务行（含复选、项目徽章、日期、悬浮微操作） */
function TodoRow({ task }: { task: TaskListItem }) {
  const completeTask = useCompleteTask();
  const overdue = isOverdue(task.due_date);

  return (
    <div
      data-testid={`todo-row-${task.id}`}
      className="group flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-secondary/50"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            role="checkbox"
            aria-checked={false}
            data-testid={`todo-checkbox-${task.id}`}
            onClick={() =>
              completeTask.mutate({ id: task.id, complete: true })
            }
            className="group/cb flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border-2 border-primary/50 transition-colors hover:border-primary hover:bg-primary/10"
          >
            <Check className="h-2.5 w-2.5 text-primary opacity-0 transition-opacity group-hover/cb:opacity-60" />
          </button>
        </TooltipTrigger>
        <TooltipContent>标记完成</TooltipContent>
      </Tooltip>

      <Link
        to={`/tasks?focus=${encodeURIComponent(task.id)}`}
        className="min-w-0 flex-1 truncate text-xs text-foreground/90 transition-colors hover:text-primary"
      >
        {task.title}
      </Link>

      {/* 悬浮微操作：平时隐藏，hover 行时淡入 */}
      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              to={`/tasks?task=${encodeURIComponent(task.id)}`}
              aria-label="打开任务"
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
            >
              <SquareArrowOutUpRight className="h-3 w-3" />
            </Link>
          </TooltipTrigger>
          <TooltipContent>打开任务</TooltipContent>
        </Tooltip>
        {task.project_id && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                to={`/projects/${encodeURIComponent(task.project_id)}`}
                aria-label="打开项目"
                className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
              >
                <Folder className="h-3 w-3" />
              </Link>
            </TooltipTrigger>
            <TooltipContent>
              所属项目：{task.project_name ?? "未命名"}
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {task.project_name && (
        <Badge
          variant="outline"
          className="hidden h-4 max-w-[84px] shrink-0 truncate border-border/60 bg-secondary/40 px-1.5 text-[9px] font-normal text-muted-foreground sm:inline-flex"
        >
          {task.project_name}
        </Badge>
      )}

      {task.due_date && (
        <span
          className={cn(
            "shrink-0 text-[10px] tabular-nums",
            overdue
              ? "rounded-full bg-destructive/10 px-1.5 py-0.5 text-destructive"
              : "text-muted-foreground",
          )}
        >
          {formatDate(task.due_date)}
        </span>
      )}
    </div>
  );
}

/** 分组小标题 */
function GroupHeader({
  label,
  count,
  tone,
}: {
  label: string;
  count: number;
  tone: "danger" | "muted";
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 px-2 pb-0.5 pt-1.5 text-[10px] font-medium",
        tone === "danger" ? "text-destructive/80" : "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          tone === "danger" ? "bg-destructive/70" : "bg-muted-foreground/50",
        )}
      />
      {label}
      <span className="tabular-nums opacity-70">{count}</span>
    </div>
  );
}

export function DashboardTodoCard({ todos, todayDone, isLoading }: Props) {
  const createTask = useCreateTask();
  const [quickTitle, setQuickTitle] = useState("");
  const [doneOpen, setDoneOpen] = useState(false);

  const overdueTasks = todos.filter((t) => isOverdue(t.due_date));
  const plannedTasks = todos.filter((t) => !isOverdue(t.due_date));

  async function handleQuickAdd() {
    const title = quickTitle.trim();
    if (!title) return;
    try {
      await createTask.mutateAsync({
        title,
        priority: 2,
        due_date: todayDefaultDueDate(),
        inbox: true,
      });
      setQuickTitle("");
    } catch (e) {
      toast.error(`创建任务失败：${errorMessage(e)}`);
    }
  }

  return (
    <Card
      className="flex min-h-0 flex-1 flex-col border-border/60 shadow-sm"
      data-testid="dashboard-todo"
    >
      <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-2 pt-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
            <ListTodo className="h-3.5 w-3.5" />
          </span>
          今日待办
        </CardTitle>
        <Button asChild variant="ghost" size="sm" className="h-6 px-2 text-[11px]">
          <Link to="/tasks">
            任务台 <ArrowRight className="ml-0.5 h-3 w-3" />
          </Link>
        </Button>
      </CardHeader>

      {/* 内联快捷录入框 */}
      <div className="px-4 pb-2">
        <div className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-secondary/20 px-2.5 transition-colors focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15">
          <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <Input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleQuickAdd();
              }
            }}
            placeholder="快速添加今日待办，按 Enter 创建…"
            disabled={createTask.isPending}
            data-testid="dashboard-quick-add"
            className="h-8 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
          />
        </div>
      </div>

      <CardContent className="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pb-2">
        <div className="min-h-0 flex-1 overflow-auto">
          {isLoading ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              加载中…
            </div>
          ) : todos.length === 0 ? (
            <div className="py-8 text-center">
              <div className="text-xs font-medium">今日无待办</div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                享受一段专注时光
              </div>
            </div>
          ) : (
            <div> 
              {overdueTasks.length > 0 && (
                <div data-testid="todo-group-overdue">
                  <GroupHeader
                    label="已逾期"
                    count={overdueTasks.length}
                    tone="danger"
                  />
                  {overdueTasks.map((t) => (
                    <TodoRow key={t.id} task={t} />
                  ))}
                </div>
              )}
              {plannedTasks.length > 0 && (
                <div data-testid="todo-group-planned">
                  {overdueTasks.length > 0 && (
                    <GroupHeader
                      label="今日计划"
                      count={plannedTasks.length}
                      tone="muted"
                    />
                  )}
                  {plannedTasks.map((t) => (
                    <TodoRow key={t.id} task={t} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 已完成折叠区（仅当今日有已完成任务） */}
        {todayDone > 0 && (
          <div className="mt-1 shrink-0 border-t border-border/50 pt-1.5">
            <button
              type="button"
              onClick={() => setDoneOpen((v) => !v)}
              data-testid="todo-done-toggle"
              className="flex w-full items-center gap-1 rounded-md px-2 py-1 text-[10px] text-muted-foreground transition-colors hover:bg-secondary/40"
            >
              <ChevronRight
                className={cn(
                  "h-3 w-3 transition-transform",
                  doneOpen && "rotate-90",
                )}
              />
              已完成 ({todayDone})
            </button>
            {doneOpen && (
              <div
                className="px-2 pb-1 pt-0.5 text-[10px] text-muted-foreground"
                data-testid="todo-done-body"
              >
                今日已完成 {todayDone} 项 ·{" "}
                <Link
                  to="/tasks?view=completed"
                  className="text-primary hover:underline"
                >
                  前往任务台查看
                </Link>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
