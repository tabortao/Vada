import { useEffect, useState } from "react";
import { Play, Square, Hourglass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useFocusStats, useStartFocus, useStopFocus } from "@/hooks/useFocus";
import { cn } from "@/lib/cn";

interface Props {
  /** 当前选中的任务 ID（必须已关联项目才能开始专注） */
  taskId?: string | null;
  /** 任务标题（用于显示） */
  taskTitle?: string | null;
  /** 自定义类名 */
  className?: string;
}

/**
 * 自由计时组件
 *
 * 行为：
 * - 选中任务后点击「开始」→ 调用 `focus_start` (mode=free)
 * - 计时器从 00:00 开始正向累计（秒级 tick）
 * - 手动「停止」→ 调用 `focus_stop`，可附带 note（本次专注小结）
 * - 显示当前运行中 session（来自 `focus_stats`）
 * - 任务为空时按钮 disabled
 *
 * 与 PomodoroTimer 区别：
 * - 无倒计时上限
 * - 停止时支持填写 note（可选）
 * - 仅在 `mode=free` 时匹配当前 session
 */
export function FreeTimer({ taskId, taskTitle, className }: Props) {
  const { data: stats } = useFocusStats();
  const startMutation = useStartFocus();
  const stopMutation = useStopFocus();

  const current = stats?.current_session ?? null;
  const isRunningFree =
    current !== null && current.mode === "free" && current.task_id === taskId;

  // 已运行秒数
  const [elapsedSec, setElapsedSec] = useState(0);
  // 停止时附带的 note
  const [note, setNote] = useState("");

  // 新 session 启动时重置 elapsed + note
  useEffect(() => {
    if (isRunningFree) {
      const start = new Date(current.started_at).getTime();
      const elapsed = Math.max(0, Math.floor((Date.now() - start) / 1000));
      setElapsedSec(elapsed);
      setNote("");
    } else {
      setElapsedSec(0);
    }
  }, [isRunningFree, current?.started_at]);

  // tick
  useEffect(() => {
    if (!isRunningFree) return;
    const t = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [isRunningFree]);

  const handleStart = () => {
    if (!taskId) return;
    startMutation.mutate({ task_id: taskId, mode: "free" });
  };

  const handleStop = () => {
    if (!current) return;
    const trimmed = note.trim();
    stopMutation.mutate({
      id: current.id,
      interrupted: false,
      interrupt_reason: null,
      note: trimmed === "" ? null : trimmed,
      // v2.0.0 需求 8：自由计时传实际已用秒数
      duration_seconds: elapsedSec,
    });
  };

  const hh = String(Math.floor(elapsedSec / 3600)).padStart(2, "0");
  const mm = String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");
  const display = elapsedSec >= 3600 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Hourglass className="h-4 w-4" />
          自由计时
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pb-4">
        {/* 累计时间显示 */}
        <div className="flex flex-col items-center">
          <div
            className={cn(
              "tabular-nums text-5xl font-semibold tracking-tight",
              isRunningFree ? "text-primary" : "text-muted-foreground/60"
            )}
            data-testid="free-timer"
          >
            {display}
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={cn(
                "h-full transition-all duration-1000",
                isRunningFree ? "bg-primary" : "bg-muted"
              )}
              style={{ width: isRunningFree ? "100%" : "0%" }}
            />
          </div>
        </div>

        {/* 任务上下文 */}
        <div className="text-center text-xs text-muted-foreground" data-testid="free-task">
          {taskTitle ? (
            <span>
              当前任务：<span className="text-foreground">{taskTitle}</span>
            </span>
          ) : (
            <span>请先在任务台选择一个任务</span>
          )}
        </div>

        {/* note 输入（仅运行中显示） */}
        {isRunningFree && (
          <div className="space-y-1">
            <Input
              data-testid="free-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="本次专注小结（可选）"
              className="h-8 text-xs"
            />
          </div>
        )}

        {/* 控制按钮 */}
        <div className="flex justify-center">
          {isRunningFree ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleStop}
              disabled={stopMutation.isPending}
              data-testid="free-stop"
            >
              <Square className="h-3.5 w-3.5" />
              停止
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={handleStart}
              disabled={!taskId || startMutation.isPending}
              data-testid="free-start"
            >
              <Play className="h-3.5 w-3.5" />
              开始
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
