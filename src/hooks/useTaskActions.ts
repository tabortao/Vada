/**
 * useTaskActions — 任务级公共操作 hook（v2.14.0 / T-3053）
 *
 * 设计目的：
 * - 抽取 `TaskDetailPanel.FocusLauncher::handleStart` 的 30+ 行核心流程
 *   （停旧 session → 开新 session → 推悬浮球状态 + 错误处理）
 *   为公共 hook，让 `TaskItem` / `KanbanCard` 也能用右键菜单直接启动专注。
 * - 避免在多个组件里重复实现"切换任务时停掉旧 session" 的边界逻辑。
 *
 * 范围（v2.14.0）：
 * - **仅 `startFocus(task, mode)`**：4 个新菜单项里"开始专注"是唯一涉及
 *   跨 IPC 复杂流程的操作（"改优先级" / "改标签" 走 `useUpdateTask`，
 *   "提醒" 仅 `setState` 弹 Dialog）
 * - `TaskDetailPanel.FocusLauncher` **暂不接入**本 hook —— 它的实时 tick
 *   推送悬浮球状态逻辑耦合较深（每秒计算 remainingSec / elapsedSec），
 *   属于后续 follow-up
 *
 * 用法：
 * ```ts
 * const { startFocus } = useTaskActions();
 * const handleStartPomodoro = (mode) => { void startFocus(task, mode); };
 * ```
 */
import { useCallback } from "react";
import { useFocusStats, useStartFocus, useStopFocus } from "@/hooks/useFocus";
import { useSettings } from "@/hooks/useSettings";
import { sendFloatingBallState } from "@/lib/floatingBall";
import { errorMessage } from "@/lib/errors";
import { POMODORO_MINUTES } from "@/types/focus";
import type { Task } from "@/types/task";
import { toast } from "sonner";

export interface UseTaskActionsResult {
  /** 当前是否有运行中的专注 session（含暂停）——用于 UI 展示"运行中"标记 */
  isThisTaskRunning: boolean;
  /** 是否正在启动中（用于 UI 禁用按钮） */
  isStarting: boolean;
  /**
   * 启动一个任务的专注 session。
   *
   * - 若当前已有**别的任务**在跑 → 先 `stopMutation` 旧 session
   *   （`interrupted: true, interrupt_reason: "switch_task"`），
   *   再开新 session。
   * - 后端 `focus_start` 会自动弹出悬浮球窗口（v2.2.5 行为）。
   * - 启动成功后 300ms 推送初始状态给悬浮球（等子窗口 listen 注册）。
   * - 失败时 `toast.error` 提示 + `console.error` 留痕。
   */
  startFocus: (task: Task, mode: "pomodoro" | "free") => Promise<void>;
}

/**
 * 任务级操作 hook（v2.14.0）
 *
 * 复用 `TaskDetailPanel.FocusLauncher::handleStart` 的核心流程，
 * 让右键菜单启动专注时不需要复制粘贴 30+ 行 IPC 处理代码。
 */
export function useTaskActions(): UseTaskActionsResult {
  const { data: stats } = useFocusStats();
  const { data: settings } = useSettings();
  const startMutation = useStartFocus();
  const stopMutation = useStopFocus();

  const current = stats?.current_session ?? null;

  /**
   * 启动专注。
   *
   * 流程：
   * 1. 校验 task.id 存在
   * 2. 若已有别的任务在跑 → 停掉旧 session（interrupted=true, switch_task）
   * 3. 调 startMutation 启动新 session
   * 4. 300ms 后推送初始 FloatingBallState 给子窗口
   * 5. 失败时 toast 提示 + console.error
   *
   * 实现与 TaskDetailPanel.FocusLauncher::handleStart 保持完全一致
   * （[TaskDetailPanel.tsx:652-692]），保证两处入口行为统一。
   */
  const startFocus = useCallback(
    async (task: Task, mode: "pomodoro" | "free") => {
      if (!task.id) {
        toast.error("无法启动专注：未找到任务 ID");
        return;
      }
      try {
        // 如果当前有别的 session 在跑，先停掉它
        if (current && current.task_id !== task.id) {
          try {
            await stopMutation.mutateAsync({
              id: current.id,
              interrupted: true,
              interrupt_reason: "switch_task",
            });
          } catch {
            // 旧 session stop 失败（可能已结束），忽略继续创建新 session
          }
        }
        // 启动新 session（后端 focus_start 会直接弹出悬浮球窗口）
        const session = await startMutation.mutateAsync({
          task_id: task.id,
          mode,
        });
        // 推送初始状态给悬浮球（延迟 300ms 确保子窗口 listen 已注册）
        const totalMin = Math.max(
          1,
          settings?.pomodoro_default_minutes ?? POMODORO_MINUTES,
        );
        const totalSec = mode === "pomodoro" ? totalMin * 60 : 0;
        setTimeout(() => {
          void sendFloatingBallState({
            mode,
            task_title: task.title,
            seconds: totalSec,
            total_seconds: totalSec,
            running: true,
            paused: false,
            session_id: session.id,
          });
        }, 300);
      } catch (e) {
        const msg = errorMessage(e);
        // eslint-disable-next-line no-console
        console.error("[useTaskActions] startFocus failed:", e);
        // 真实错误显示出来，方便用户反馈具体原因
        toast.error(`专注启动失败：${msg}`);
      }
    },
    [current, settings, startMutation, stopMutation],
  );

  return {
    isThisTaskRunning: current !== null,
    isStarting: startMutation.isPending,
    startFocus,
  };
}
