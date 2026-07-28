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
 * v2.2.4 修复：不再静默吞掉错误，让 handleStart 的 catch 能记录到 console.error，
 * 方便用户在开发者工具中看到真正的失败原因（如窗口创建失败）。
 */
export async function openFloatingBall(): Promise<void> {
  await call<void>("floating_ball_show");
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

/**
 * 构建悬浮球原生 title（v2.25.1 / T-3088）
 *
 * 用户原话："悬浮球显示的'双击结束/按住拖动移动/右键菜单'就可以不受窗口大小限制，
 *          显示在最上方，鼠标指向悬浮球的任务标题显示，是不是可以借鉴它呢。"
 *
 * 设计：
 * - 浏览器原生 `title` 属性完全不受 240x240 悬浮窗窗口限制
 * - 任务名 + 操作提示合并到 title 字符串，多行用 `\n` 分隔（浏览器原生 title 支持换行）
 * - 任务名为空时仅显示操作提示
 *
 * @param taskTitle 当前正在计时的任务名（可空字符串）
 * @returns 浏览器原生 title 字符串
 *
 * 边界：
 * - taskTitle 为空/null/undefined → 返回纯操作提示
 * - taskTitle 极长 → 原生 title 完整显示（不被窗口截断）
 */
export function buildBallTitle(taskTitle: string | null | undefined): string {
  const HINT = "双击结束 / 按住拖动移动 / 右键菜单";
  const trimmed = (taskTitle ?? "").trim();
  if (!trimmed) return HINT;
  return `正在计时：${trimmed}\n${HINT}`;
}
