/**
 * 任务进度（0-100）的统一取值规则（v2.30.7）
 *
 * 任务详情「工作区」进度条与时间轴条形**必须**都调用这里，
 * 保证两处百分比严格一致（用户反馈：时间轴百分比要和进度条一致）。
 *
 * 规则：
 * - **已完成任务**：固定 100%（完成即视为做完，避免出现「已完成 0%」的怪象）
 * - **其它任务**：取手动设置的 `progress`；未设置 / 非法值按 0
 * - 越界值统一 clamp 到 0-100（与后端 `task_update` 的 clamp 保持一致）
 */

/** 归一化为 0-100 的整数（非有限值按 0） */
export function clampTaskProgress(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

/**
 * 计算任务的有效进度
 *
 * @param progress 任务手动设置的进度（`tasks.progress`，可缺省）
 * @param completed 是否为已完成任务（完成态固定 100%）
 * @returns 0-100 的整数
 */
export function resolveTaskProgress(progress: number | undefined, completed: boolean): number {
  if (completed) return 100;
  return clampTaskProgress(progress);
}
