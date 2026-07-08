import { useEffect, useState } from "react";
import { Play, Square, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFocusStats, useStartFocus, useStopFocus } from "@/hooks/useFocus";
import { useSettings } from "@/hooks/useSettings";
import { POMODORO_MINUTES } from "@/types/focus";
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
 * 番茄钟组件
 *
 * 行为：
 * - 选中任务后点击「开始」→ 调用 `focus_start` (mode=pomodoro)
 * - 倒计时读取设置中的 `pomodoro_default_minutes`（默认 25），归零 / 手动「停止」→ 调用 `focus_stop`
 * - 显示当前运行中 session（来自 `focus_stats`）
 * - 任务为空时按钮 disabled
 */
export function PomodoroTimer({ taskId, taskTitle, className }: Props) {
  const { data: stats } = useFocusStats();
  const { data: settings } = useSettings();
  const startMutation = useStartFocus();
  const stopMutation = useStopFocus();

  // 番茄钟时长优先从 settings 读取，fallback 到 25
  const totalMin = Math.max(
    1,
    settings?.pomodoro_default_minutes ?? POMODORO_MINUTES
  );
  const totalSec = totalMin * 60;

  const current = stats?.current_session ?? null;
  const isRunningPomodoro =
    current !== null && current.mode === "pomodoro" && current.task_id === taskId;

  // 倒计时（秒）
  const [remainingSec, setRemainingSec] = useState(totalSec);

  // 当新 session 启动时重置倒计时
  useEffect(() => {
    if (isRunningPomodoro) {
      // 服务端 started_at 到现在的差值
      const start = new Date(current.started_at).getTime();
      const elapsedSec = Math.max(0, Math.floor((Date.now() - start) / 1000));
      setRemainingSec(Math.max(0, totalSec - elapsedSec));
    } else {
      setRemainingSec(totalSec);
    }
  }, [isRunningPomodoro, current?.started_at, totalSec]);

  // 倒计时 tick
  useEffect(() => {
    if (!isRunningPomodoro) return;
    const t = setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [isRunningPomodoro]);

  const handleStart = () => {
    if (!taskId) return;
    startMutation.mutate({ task_id: taskId, mode: "pomodoro" });
  };

  const handleStop = () => {
    if (!current) return;
    stopMutation.mutate({
      id: current.id,
      interrupted: remainingSec > 0,
      interrupt_reason: remainingSec > 0 ? "user_stop" : null,
    });
  };

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");
  const progress = ((totalSec - remainingSec) / totalSec) * 100;

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Timer className="h-4 w-4" />
          番茄钟
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pb-4">
        {/* 倒计时显示 */}
        <div className="flex flex-col items-center">
          <div
            className={cn(
              "tabular-nums text-5xl font-semibold tracking-tight",
              isRunningPomodoro ? "text-primary" : "text-muted-foreground/60"
            )}
            data-testid="pomodoro-timer"
          >
            {mm}:{ss}
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={cn(
                "h-full transition-all duration-1000",
                isRunningPomodoro ? "bg-primary" : "bg-muted"
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* 任务上下文 */}
        <div className="text-center text-xs text-muted-foreground" data-testid="pomodoro-task">
          {taskTitle ? (
            <span>
              当前任务：<span className="text-foreground">{taskTitle}</span>
            </span>
          ) : (
            <span>请先在任务台选择一个任务</span>
          )}
        </div>

        {/* 控制按钮 */}
        <div className="flex justify-center">
          {isRunningPomodoro ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleStop}
              disabled={stopMutation.isPending}
              data-testid="pomodoro-stop"
            >
              <Square className="h-3.5 w-3.5" />
              停止
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={handleStart}
              disabled={!taskId || startMutation.isPending}
              data-testid="pomodoro-start"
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
