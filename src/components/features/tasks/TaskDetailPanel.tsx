import { useState } from "react";
import { X, Timer, Paperclip, Info, Edit, Hourglass, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttachmentPanel } from "@/components/features/attachments/AttachmentPanel";
import { Empty } from "@/components/features/common/Empty";
import { useFocusStats, useStartFocus, useStopFocus } from "@/hooks/useFocus";
import { useSettings } from "@/hooks/useSettings";
import { openFloatingBall, closeFloatingBall, sendFloatingBallState } from "@/lib/floatingBall";
import {
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  formatDate,
  isOverdue,
} from "@/lib/format";
import { POMODORO_MINUTES } from "@/types/focus";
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
 * - 第 1 个 Tab（工作区）：上方显示附件，最下方显示专注（番茄钟 + 自由计时 两个图标入口）
 * - 第 2 个 Tab：任务详情
 * - 启动专注后弹出桌面悬浮球
 */
export function TaskDetailPanel({ task, projectName, onClose, onEdit }: Props) {
  const [tab, setTab] = useState<"workspace" | "details">("workspace");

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
          <TabsList className="mx-3 mt-2 grid grid-cols-2" data-testid="task-detail-tabs">
            <TabsTrigger value="workspace" data-testid="tab-workspace" className="text-xs">
              <Paperclip className="mr-1 h-3 w-3" />
              工作区
            </TabsTrigger>
            <TabsTrigger value="details" data-testid="tab-details" className="text-xs">
              <Info className="mr-1 h-3 w-3" />
              详情
            </TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            <TabsContent value="workspace" className="mt-0 flex h-full flex-col gap-3">
              {/* 上方：附件 */}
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

              {/* 下方：专注（两图标入口） */}
              <FocusLauncher taskId={task.id} taskTitle={task.title} />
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

/**
 * 任务详情面板底部：专注启动器
 *
 * - 番茄钟 + 自由计时 各一个图标按钮
 * - 点击图标 → 启动对应模式专注 session + 弹出桌面悬浮球
 * - 当前任务正在专注时，切换为倒计时 / 累计显示 + 停止按钮
 */
function FocusLauncher({ taskId, taskTitle }: { taskId: string; taskTitle: string }) {
  const { data: stats } = useFocusStats();
  const { data: settings } = useSettings();
  const startMutation = useStartFocus();
  const stopMutation = useStopFocus();

  const current = stats?.current_session ?? null;
  const isThisTask = current !== null && current.task_id === taskId;
  const mode = current?.mode ?? null;

  // 番茄钟时长（分钟）：设置优先 → fallback 25
  const totalMin = Math.max(
    1,
    settings?.pomodoro_default_minutes ?? POMODORO_MINUTES
  );

  // 计算显示时间
  const startedAt = current?.started_at ? new Date(current.started_at).getTime() : 0;
  const elapsedSec = isThisTask && startedAt
    ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
    : 0;
  const displaySec =
    mode === "pomodoro"
      ? Math.max(0, totalMin * 60 - elapsedSec)
      : elapsedSec;

  const mm = String(Math.floor(displaySec / 60)).padStart(2, "0");
  const ss = String(displaySec % 60).padStart(2, "0");
  const progress =
    mode === "pomodoro"
      ? (elapsedSec / (totalMin * 60)) * 100
      : 100;

  // 启动专注
  const handleStart = async (m: "pomodoro" | "free") => {
    if (!taskId) return;
    try {
      await startMutation.mutateAsync({ task_id: taskId, mode: m });
      // 弹出桌面悬浮球
      await openFloatingBall();
    } catch (e) {
      // ignore
    }
  };

  // 停止专注
  const handleStop = async () => {
    if (!current) return;
    try {
      await stopMutation.mutateAsync({
        id: current.id,
        interrupted: mode === "pomodoro" ? displaySec > 0 : false,
        interrupt_reason: mode === "pomodoro" && displaySec > 0 ? "user_stop" : null,
      });
      await closeFloatingBall();
    } catch (e) {
      // ignore
    }
  };

  // 同步时间到悬浮球
  if (isThisTask) {
    void sendFloatingBallState({
      mode: mode as "pomodoro" | "free",
      task_title: taskTitle,
      seconds: displaySec,
      total_seconds: mode === "pomodoro" ? totalMin * 60 : 0,
      running: true,
    });
  }

  return (
    <div
      className="rounded-lg border border-border bg-card p-3"
      data-testid="focus-launcher"
    >
      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <Timer className="h-3 w-3" />
        专注
      </div>

      {isThisTask ? (
        // 运行中：倒计时 / 累计时间 + 停止按钮
        <div className="flex flex-col items-center gap-2" data-testid="focus-launcher-running">
          <div
            className={cn(
              "tabular-nums text-3xl font-semibold",
              "text-primary"
            )}
            data-testid="focus-launcher-timer"
          >
            {mm}:{ss}
          </div>
          {mode === "pomodoro" && (
            <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-primary transition-all duration-1000"
                style={{ width: `${Math.min(100, progress)}%` }}
              />
            </div>
          )}
          <div className="text-center text-[10px] text-muted-foreground">
            {mode === "pomodoro" ? "番茄钟倒计时" : "自由计时"} ·{" "}
            <span className="text-foreground">{taskTitle}</span>
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleStop}
            disabled={stopMutation.isPending}
            data-testid="focus-launcher-stop"
            className="w-full"
          >
            <Square className="h-3.5 w-3.5" />
            停止
          </Button>
        </div>
      ) : (
        // 未运行：两个图标入口
        <div className="grid grid-cols-2 gap-2" data-testid="focus-launcher-icons">
          <button
            onClick={() => handleStart("pomodoro")}
            disabled={!taskId || startMutation.isPending}
            data-testid="focus-launcher-pomodoro"
            className={cn(
              "flex flex-col items-center gap-1 rounded-md border border-border bg-secondary/30 px-3 py-4 text-xs transition-colors",
              "hover:border-primary/50 hover:bg-primary/10 hover:text-primary",
              "disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-secondary/30 disabled:hover:text-current"
            )}
            title="启动番茄钟（倒计时）"
          >
            <Timer className="h-6 w-6" />
            <span className="font-medium">番茄钟</span>
            <span className="text-[10px] text-muted-foreground">{totalMin} 分钟</span>
          </button>
          <button
            onClick={() => handleStart("free")}
            disabled={!taskId || startMutation.isPending}
            data-testid="focus-launcher-free"
            className={cn(
              "flex flex-col items-center gap-1 rounded-md border border-border bg-secondary/30 px-3 py-4 text-xs transition-colors",
              "hover:border-primary/50 hover:bg-primary/10 hover:text-primary",
              "disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-secondary/30 disabled:hover:text-current"
            )}
            title="启动自由计时（正计时）"
          >
            <Hourglass className="h-6 w-6" />
            <span className="font-medium">自由计时</span>
            <span className="text-[10px] text-muted-foreground">正计时</span>
          </button>
        </div>
      )}
    </div>
  );
}
