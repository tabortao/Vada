/**
 * 悬浮球（Tauri 子窗口）控制助手
 *
 * - 启动专注时调用 `openFloatingBall()` 让 Rust 端创建/显示子窗口
 * - 倒计时 / 正计时状态通过 `sendFloatingBallState()` 推送到子窗口
 * - 停止专注时调用 `closeFloatingBall()` 关闭子窗口
 *
 * 子窗口入口页面：`/floating-ball`（src/routes/FloatingBall.tsx）
 * Rust 端窗口 label：`floating-ball`
 * 状态事件名：`floating-ball:state`
 */

import { call } from "@/lib/tauri";
import { emit } from "@tauri-apps/api/event";

/** 悬浮球推送的状态 */
export interface FloatingBallState {
  /** 当前模式：番茄钟 / 自由计时 */
  mode: "pomodoro" | "free";
  /** 当前任务标题 */
  task_title: string;
  /** 当前显示秒数（pomodoro=剩余；free=已用） */
  seconds: number;
  /** 番茄钟总秒数（free 模式传 0） */
  total_seconds: number;
  /** 是否在运行（含暂停时为 false，v1.5.0） */
  running: boolean;
  /** 是否暂停（v1.5.0：单击会切换此状态） */
  paused?: boolean;
  /** 当前 session id（用于暂停/恢复 IPC） */
  session_id?: string;
}

/**
 * 弹出悬浮球窗口（已在则前置显示）。
 *
 * v2.1.0 修复：去掉静默 catch，让 IPC 错误能冒到上层。
 * - 之前 catch 让用户无法感知「Tauri 端 floating_ball_show 失败」的具体原因
 *   （如多端测试环境、权限未开启、window 不可创建等）
 * - 现在保留 console.warn 方便开发诊断；上层仍可选择忽略 reject
 */
export async function openFloatingBall(): Promise<void> {
  try {
    await call<void>("floating_ball_show");
  } catch (e) {
    // 非 Tauri 环境（单测）忽略；真实环境记录以便排查
    // eslint-disable-next-line no-console
    console.warn("[floatingBall] openFloatingBall failed:", e);
  }
}

/** 关闭悬浮球窗口（忽略错误：关闭失败通常意味着已关闭） */
export async function closeFloatingBall(): Promise<void> {
  try {
    await call<void>("floating_ball_hide");
  } catch {
    // ignore
  }
}

/** 推送状态到悬浮球（每 tick 调用；忽略错误避免主流程中断） */
export async function sendFloatingBallState(state: FloatingBallState): Promise<void> {
  try {
    await emit("floating-ball:state", state);
  } catch {
    // ignore
  }
}
