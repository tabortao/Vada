import { useState } from "react";
import { X, Timer, Paperclip, Info, Edit } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PomodoroTimer } from "@/components/features/focus/PomodoroTimer";
import { FreeTimer } from "@/components/features/focus/FreeTimer";
import { AttachmentPanel } from "@/components/features/attachments/AttachmentPanel";
import { Empty } from "@/components/features/common/Empty";
import {
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  formatDate,
  isOverdue,
} from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Task } from "@/types/task";

interface Props {
  /** 当前展开的任务（null 则面板不显示） */
  task: Task | null;
  /** 项目名称（用于显示） */
  projectName?: string;
  /** 关闭面板 */
  onClose: () => void;
  /** 点击「编辑」按钮（打开编辑对话框） */
  onEdit?: (task: Task) => void;
}

/**
 * 任务详情面板
 *
 * - 右侧滑入（width 420px）
 * - Tabs：专注（Pomodoro + Free 切换）/ 附件 / 详情
 * - 关闭按钮 + Esc 键关闭
 * - 任务无项目时，附件 Tab 显示「需先关联项目」提示
 */
export function TaskDetailPanel({ task, projectName, onClose, onEdit }: Props) {
  const [tab, setTab] = useState<"focus" | "attachments" | "details">("focus");

  if (!task) return null;

  const isDone = task.status === "done";
  const hasProject = !!task.project_id;

  return (
    <>
      {/* 半透明遮罩 */}
      <div
        className="fixed inset-0 z-30 bg-background/30 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        data-testid="task-detail-overlay"
      />
      <aside
        role="dialog"
        aria-label="任务详情"
        className="fixed right-0 top-0 z-40 flex h-full w-[420px] max-w-[90vw] flex-col border-l border-border bg-card shadow-2xl animate-in slide-in-from-right"
        data-testid="task-detail-panel"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-border p-3">
          <div className="flex-1 min-w-0">
            <div className="mb-1 flex items-center gap-1.5">
              <span
                className={cn("h-2 w-2 flex-shrink-0 rounded-full")}
                style={{ background: PRIORITY_COLORS[task.priority] }}
                title={PRIORITY_LABELS[task.priority]}
              />
              <Badge variant="outline" className="text-[10px]">
                {projectName ?? "收件箱"}
              </Badge>
              {isDone && (
                <Badge variant="secondary" className="text-[10px]">
                  已完成
                </Badge>
              )}
              {task.due_date && isOverdue(task.due_date) && !isDone && (
                <Badge variant="destructive" className="text-[10px]">
                  逾期
                </Badge>
              )}
            </div>
            <h2
              className={cn(
                "text-sm font-medium leading-snug",
                isDone && "line-through text-muted-foreground"
              )}
              data-testid="task-detail-title"
            >
              {task.title}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {onEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => onEdit(task)}
                title="编辑任务"
                data-testid="task-detail-edit"
              >
                <Edit className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onClose}
              title="关闭"
              data-testid="task-detail-close"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Tabs */}
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as typeof tab)}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <TabsList className="mx-3 mt-2 grid grid-cols-3" data-testid="task-detail-tabs">
            <TabsTrigger value="focus" data-testid="tab-focus" className="text-xs">
              <Timer className="mr-1 h-3 w-3" />
              专注
            </TabsTrigger>
            <TabsTrigger value="attachments" data-testid="tab-attachments" className="text-xs">
              <Paperclip className="mr-1 h-3 w-3" />
              附件
            </TabsTrigger>
            <TabsTrigger value="details" data-testid="tab-details" className="text-xs">
              <Info className="mr-1 h-3 w-3" />
              详情
            </TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            <TabsContent value="focus" className="mt-0 space-y-3">
              <PomodoroTimer taskId={task.id} taskTitle={task.title} />
              <FreeTimer taskId={task.id} taskTitle={task.title} />
            </TabsContent>

            <TabsContent value="attachments" className="mt-0">
              {hasProject ? (
                <AttachmentPanel
                  projectId={task.project_id!}
                  taskId={task.id}
                  title={`任务附件：${task.title}`}
                />
              ) : (
                <Empty
                  icon={<Paperclip className="h-6 w-6" />}
                  title="需先关联项目"
                  desc="将任务移动到项目后，可上传和管理附件"
                />
              )}
            </TabsContent>

            <TabsContent value="details" className="mt-0 space-y-3">
              <div className="space-y-2 text-xs">
                <FieldRow label="优先级">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: PRIORITY_COLORS[task.priority] }}
                    />
                    {PRIORITY_LABELS[task.priority]}
                  </span>
                </FieldRow>
                <FieldRow label="截止日期">
                  {task.due_date ? (
                    <span className={isOverdue(task.due_date) && !isDone ? "text-destructive" : ""}>
                      {formatDate(task.due_date)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">未设置</span>
                  )}
                </FieldRow>
                <FieldRow label="状态">
                  <span>{task.status}</span>
                </FieldRow>
                <FieldRow label="预估时长">
                  {task.estimated_minutes ? (
                    <span>{task.estimated_minutes} 分钟</span>
                  ) : (
                    <span className="text-muted-foreground">未设置</span>
                  )}
                </FieldRow>
                <FieldRow label="实际时长">
                  {task.actual_minutes ? (
                    <span>{task.actual_minutes} 分钟</span>
                  ) : (
                    <span className="text-muted-foreground">未设置</span>
                  )}
                </FieldRow>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  描述
                </p>
                {task.description ? (
                  <p
                    className="whitespace-pre-wrap break-words rounded-md border border-border bg-muted/30 p-2 text-xs"
                    data-testid="task-detail-description"
                  >
                    {task.description}
                  </p>
                ) : (
                  <p className="rounded-md border border-dashed border-border p-2 text-xs text-muted-foreground">
                    （暂无描述）
                  </p>
                )}
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </aside>
    </>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-secondary/30">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground">{children}</span>
    </div>
  );
}
