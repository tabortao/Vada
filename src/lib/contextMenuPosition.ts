/**
 * 任务右键菜单位置计算纯函数（v2.25.1 / T-3086）
 *
 * 用户原话："任务台页面，任务内容较多时，右击下方的任务，出现任务菜单栏还是向下显示，
 *          导致下方窗口被遮挡看不到右键菜单了，需修复"
 *
 * 问题根因：
 * - [`TaskContextMenu`](file:///d:/Code/Rust/Vada/src/components/features/tasks/TaskContextMenu.tsx)
 *   用 `position: fixed` + 鼠标坐标 `pos.x, pos.y` 自定义定位（覆盖 Radix 默认 avoidCollisions）
 * - 菜单**顶部**对齐 pos.y 向下展开，鼠标在视口下半部时菜单会被视口底/任务列表边界遮挡
 * - 该问题影响 5 个使用 TaskContextMenu 的视图（任务台列表 / 看板 / 项目 Tab / 项目详情 / 日程）
 *
 * 设计：
 * - `computeMenuTop(clientY, menuHeight, viewportHeight)` 纯函数
 *   - 鼠标 y + 菜单高度 ≤ 视口高度 → 返回 clientY（向下展开）
 *   - 鼠标 y + 菜单高度 > 视口高度 → 返回 max(0, clientY - menuHeight)（向上展开）
 * - 翻转后 top < 0 → 截断到 0（避免顶部遮挡）
 * - 菜单高度估算：~340px（10 项 × 32px + 2 分割线 + 12px padding + 余量）
 * - 函数接受 `viewportHeight` 参数（便于单测可控），调用方传 `window.innerHeight`
 *
 * 调用方：`TaskContextMenu.handleContextMenu` 中 `setPos({ y: computeMenuTop(e.clientY) })`
 *
 * 兼容性：纯函数变更，不破坏现有 5 个视图的 API / 行为。
 */

/**
 * 菜单高度估算常量（v2.25.1 / T-3086）
 *
 * - 10 个菜单项 × 32px（h-8 + p-1.5） = 320px
 * - 2 分割线 × 1px = 2px
 * - 容器 p-1.5 × 2 = 12px
 * - 合计 ≈ 334px，加 26px 余量 = 360px
 *
 * 实际菜单高度由内容决定，这里是保守估计（向上翻转时多给一些余量，避免被遮）。
 */
export const TASK_CONTEXT_MENU_ESTIMATED_HEIGHT = 360;

/**
 * 给定鼠标 clientY 和视口高度，计算菜单应使用的 top 坐标（智能翻转避免遮挡）
 *
 * @param clientY 鼠标事件 clientY 坐标（页面坐标）
 * @param menuHeight 菜单估算高度（默认 TASK_CONTEXT_MENU_ESTIMATED_HEIGHT）
 * @param viewportHeight 视口高度（默认 window.innerHeight）
 * @returns 菜单应使用的 top 坐标（已应用翻转逻辑）
 *
 * 翻转规则：
 * - 鼠标下方空间 ≥ 菜单高度 → 返回 clientY（向下展开，菜单顶部 = 鼠标位置）
 * - 鼠标下方空间 < 菜单高度 → 返回 max(0, clientY - menuHeight)（向上展开，菜单底部 = 鼠标位置）
 *
 * 边界：
 * - 翻转后 top 仍 < 0 → 截断到 0（避免菜单顶部被视口顶部遮挡）
 * - clientY < 0 / menuHeight = 0 / viewportHeight = 0 → 仍返回有效数值
 */
export function computeMenuTop(
  clientY: number,
  menuHeight: number = TASK_CONTEXT_MENU_ESTIMATED_HEIGHT,
  viewportHeight: number = typeof window === "undefined" ? 0 : window.innerHeight,
): number {
  // 边界：视口高度未知（SSR / 非浏览器环境）→ 直接返回 clientY，不翻转
  if (viewportHeight <= 0) return clientY;
  // 边界：菜单高度为 0 / 负数 → 返回 clientY（向上翻转会得到错误结果）
  if (menuHeight <= 0) return clientY;

  const spaceBelow = viewportHeight - clientY;
  // 鼠标下方空间足够 → 向下展开
  if (spaceBelow >= menuHeight) return clientY;
  // 鼠标下方空间不足 → 向上展开，菜单底部对齐鼠标位置
  return Math.max(0, clientY - menuHeight);
}
