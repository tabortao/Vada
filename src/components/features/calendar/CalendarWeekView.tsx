/**
 * CalendarWeekView 组件（v2.6.12 / T-1061 / v2.6.13 增强 / v2.6.15 重构 / v2.6.16 增强 / v2.6.17 重叠修复 / v2.6.18 行优先重构）
 *
 * 日历周视图：7 列（周一-周日）× 15 段时间轴。
 *
 * 设计要点（参考滴答清单周视图截图 `20260714_周视图.png`）：
 * - 顶部表头：周数（36周）+ 周一-周日中文 + 日期数字（今天加圆圈）
 * - 左侧时间轴：**15 段时间轴**（v2.6.15 增强）：
 *   - "00:00-07:00"（合并段，7 小时）—— 夜间无任务时压缩为 1 行
 *   - "08:00" / "09:00" / "10:00" / "11:00" —— 上午
 *   - "正午" —— 12:00 单独行
 *   - "13:00" / "14:00" / "15:00" / "16:00" / "17:00" / "18:00" / "19:00" / "20:00" —— 下午
 *   - "21:00-00:00"（合并段，3 小时）—— 夜间无任务时压缩为 1 行
 * - 每行 1 个 slot 高度（可调整 SLOT_HEIGHT）
 * - 任务块：基于 taskTimeKey + WEEK_TIME_SLOTS 提取的 slot 位置计算 Y 坐标
 *   - 顶部：项目色色块（"▍" 视觉风格，参考滴答清单）
 *   - 中部：项目色背景（10% 透明）+ 标题
 *   - **v2.6.18 重构**：**移除时间范围显示**（"8:30 - 9:30"），节省空间
 *   - 不同项目用不同背景色（v2.6.15 增强）
 * - 任务块点击 → onOpenDetail（fallback onEdit）
 *
 * v2.6.13 增强（T-1062）：
 * - 任务块 top 位置：按"压缩后累积位置"计算（有任务的小时用 HOUR_HEIGHT，
 *   无任务的小时用 COMPRESSED_HOUR_HEIGHT），仍精确对齐到当前小时行内
 *
 * v2.6.15 增强（T-1064）：
 * - **15 段时间轴**：替换 v2.6.13 的 24 行（每小时 1 行），贴合滴答清单截图
 *   把 00-07、21-24 合并为各 1 行，正午单独 1 行（共 15 行）
 * - **任务创建时间与系统时间一致**：用 toLocalDateTimeInputValue（calendarGrid）转换
 *   编辑模式填入 datetime-local 的字符串，**避免脏数据（带 Z 的 UTC 字符串）被错误
 *   当作本地时间显示成"凌晨 06:44"**。这才是用户反馈"凌晨两点多"的真正根因。
 * - **不同项目有不同背景色**：任务块背景色从 `${color}33` 改为 `${color}1A`（10% 透明），
 *   并增加项目色左侧色条 + 顶部色块，更贴近滴答清单截图的视觉
 *
 * v2.6.16 增强（T-1065）：
 * - **时间轴标签防换行**：80px 容器 + `whitespace-nowrap` 让 "00:00-07:00" / "21:00-00:00"
 *   单行显示（v2.6.15 之前 72px 容器装不下，被折成 "00:00" / "-07:00" 两行）
 * - **点击 slot 区域创建任务**：onSlotClick(date, slot) → Calendar 路由打开 TaskFormDialog
 *   并预填 due_date = `dateKey + "T" + HH:mm`（slot 起始时间）
 * - 配合 `taskTimeKey` 兜底到 `started_at`（v2.6.16 步骤3），新建任务无需手动选时间
 *
 * v2.6.17 修复（T-1066）：
 * - **多任务同时段不重叠**：同一 slot 内有 N 个任务时，横向并排显示（每个任务占 100%/N 宽度）。
 *   实现：抽离 `layoutWeekTasks` 工具函数（calendarGrid.ts），按 slot 分桶 + 组内排序 + 计算
 *   `colInSlot / totalInSlot` 索引。任务块 left 用百分比定位，单任务时回退到 `left-0.5 right-0.5`。
 * - 不再依赖手算 topOffset / taskHeight（v2.6.15 之前的 `slotInfo * SLOT_HEIGHT + ...` 内联代码删除），
 *   全部由 `layoutWeekTasks` 返回的 `WeekTaskLayout` 驱动
 *
 * v2.6.18 重构（T-1069）：
 * - **行优先布局**（用户需求"类似月视图"）：
 *   - 移除任务块底部的时间范围（"8:30 - 9:30"）→ 节省空间
 *   - 同 slot（小时）多任务**垂直堆叠**到 3 行（每行 ≈ 18-19px）
 *   - 超出 3 个的任务 → 在第 4 行显示 `+N` 提示（与月视图 `MAX_TASKS_PER_CELL=3` 行为一致）
 * - 工具函数升级：`layoutWeekTasks` 返回的 `WeekTaskLayout` 字段从 `colInSlot / totalInSlot`
 *   改为 `rowInSlot / totalRows / hiddenCount`，任务块用 `top: rowInSlot * rowHeight` 定位
 * - 任务块左侧 3px 色条 + 顶部 3px 色块保留（视觉一致性）
 *
 * v2.30.9 增强：
 * - 「今天」基准改由 `useToday()` 注入 `buildWeekColumns`，跨天 / 休眠唤醒 / 时区变化后自动刷新
 * - 今天更醒目：列头日期圆点（实心主色）+「今天」小标签 + 整列极淡主色底，
 *   与任务色块、hover 等其他状态保持可区分
 *
 * v2.32.2：
 * - 新增 `hideWeekends`（来自 设置 → 通用 → 日历隐藏周末）：
 *   开启后只渲染周一至周五列（网格模板 80px + repeat(5, 1fr)）
 */
import { useMemo } from "react";
import { useToday } from "@/hooks/useToday";
import {
  buildWeekColumns,
  dateKey,
  isoWeekNumber,
  layoutWeekTasks,
  startOfWeek,
  taskTimeKey,
  WEEK_TIME_SLOTS,
  type WeekTimeSlot,
} from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";
import { getProjectDisplayColor, getTaskDisplayColor } from "@/lib/projectColors";

interface Props {
  /** 当前光标日期（任意一天，组件内部取所在周） */
  cursor: Date;
  tasks: Task[];
  projects?: Project[];
  onEdit?: (taskId: string) => void;
  onOpenDetail?: (taskId: string) => void;
  /**
   * 点击某个 slot 区域触发（v2.6.16 用户需求）
   * - 第一参数：点击的日期（周一-周日）
   * - 第二参数：点击的 slot（含 startHour / startMinute）
   * - 由 Calendar 路由接收后打开 TaskFormDialog 并预填 due_date
   */
  onSlotClick?: (date: Date, slot: WeekTimeSlot) => void;
  /** v2.32.2：是否隐藏周六、周日（设置 → 通用 → 日历隐藏周末） */
  hideWeekends?: boolean;
}

/** 每个 slot 行高（像素）—— 1 行 = 1 个 slot，v2.6.15 增强 */
const SLOT_HEIGHT = 56;
/** 全天任务区域高度（像素） */
const ALL_DAY_HEIGHT = 32;

/**
 * 格式化"任务块背景色"（v2.6.17 新增）
 *
 * - 项目色（hex，如 #5B5BD6）→ 加 1A 后缀变 10% 透明（沿用 v2.6.15 视觉）
 * - 收件箱色（rgb(244, 238, 225)，已是浅米色）→ 直接使用，不再叠加透明度（否则会变成更浅的灰色）
 *
 * @param color hex 或 rgb 颜色字符串
 * @returns CSS background-color 字符串
 */
function taskBgColor(color: string): string {
  // 收件箱色是 rgb 格式，本身已浅，不再叠加 alpha
  if (color.startsWith("rgb")) return color;
  // hex 颜色加 1A = 10% 透明
  return `${color}1A`;
}

export function CalendarWeekView({
  cursor,
  tasks,
  projects,
  onEdit,
  onOpenDetail,
  onSlotClick,
  hideWeekends = false,
}: Props) {
  // v2.30.9：跨天 / 休眠唤醒后自动刷新「今天」基准（旧实现挂载时取一次快照）
  const today = useToday();
  const weekStart = useMemo(() => startOfWeek(cursor), [cursor]);
  const allCols = useMemo(
    () => buildWeekColumns(weekStart, tasks, today),
    [weekStart, tasks, today]
  );
  // v2.32.2：隐藏周末 → 只保留周一至周五列
  const cols = useMemo(
    () =>
      hideWeekends
        ? allCols.filter((c) => c.date.getDay() !== 0 && c.date.getDay() !== 6)
        : allCols,
    [allCols, hideWeekends]
  );
  /** 网格模板：左侧 80px 时间轴 + 5/7 列 */
  const gridColsClass = hideWeekends
    ? "grid-cols-[80px_repeat(5,1fr)]"
    : "grid-cols-[80px_repeat(7,1fr)]";
  const weekNum = useMemo(() => isoWeekNumber(weekStart), [weekStart]);

  const projectColorMap = useMemo(() => {
    const m = new Map<string, string>();
    if (projects) {
      for (const proj of projects) m.set(proj.id, getProjectDisplayColor(proj));
    }
    return m;
  }, [projects]);

  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded border border-border"
      data-testid="calendar-week-view"
    >
      {/* 顶部表头：周数 | 周一-周日 日期 */}
      <div
        className={cn(
          "grid flex-shrink-0 border-b border-border bg-muted/30",
          gridColsClass
        )}
      >
        <div className="border-r border-border px-2 py-1.5 text-center text-[10px] text-muted-foreground">
          {weekNum}周
        </div>
        {cols.map((col) => (
          <div
            key={col.key}
            className={cn(
              "border-r border-border px-2 py-1 text-center last:border-r-0",
              // v2.30.9：今天列头淡主色底（柔和，不抢任务色）
              col.isToday && "bg-primary/[0.06]"
            )}
            data-testid={`cal-week-header-${col.key}`}
          >
            <div className="text-[10px] text-muted-foreground">
              {col.weekdayLabel}
              {col.isToday && (
                <span
                  className="ml-1 rounded bg-primary/15 px-1 text-[9px] font-medium text-primary"
                  data-testid={`cal-week-today-badge-${col.key}`}
                >
                  今天
                </span>
              )}
            </div>
            <div
              className={cn(
                "mt-0.5 text-sm font-medium",
                col.isToday &&
                  "mx-auto inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm"
              )}
            >
              {col.date.getDate()}
            </div>
          </div>
        ))}
      </div>

      {/* 主体：左侧 15 段时间轴 + 7 列任务块 */}
      <div className={cn("grid flex-1 overflow-y-auto", gridColsClass)}>
        {/* 左侧时间轴（v2.6.15：15 个 slot） */}
        <div className="border-r border-border">
          {WEEK_TIME_SLOTS.map((slot, idx) => (
            <div
              key={idx}
              className="relative border-b border-border/40 pr-1.5 text-right text-[10px] text-muted-foreground last:border-b-0"
              style={{ height: SLOT_HEIGHT }}
              data-testid={`cal-week-timeslot-${idx}`}
            >
              {/* v2.6.16：标签加 whitespace-nowrap + leading-none，避免 "00:00-07:00" 在 80px
                  容器内被折成两行（"00:00" / "-07:00"） */}
              <span className="absolute right-1 top-0.5 whitespace-nowrap leading-none">
                {slot.label}
              </span>
            </div>
          ))}
        </div>

        {/* 7 列任务块（每列独立展示） */}
        {cols.map((col) => {
          const allDay = col.tasks.filter((t) => !taskTimeKey(t));
          const timed = col.tasks.filter((t) => taskTimeKey(t));
          const totalHeight = WEEK_TIME_SLOTS.length * SLOT_HEIGHT;
          return (
            <div
              key={col.key}
              className={cn(
                "relative border-r border-border last:border-r-0",
                // v2.30.9：今天整列极淡主色底（比 hover 更轻，任务块仍可读）
                col.isToday && "bg-primary/[0.03]"
              )}
              data-testid={`cal-week-col-${col.key}`}
            >
              {/* 全天任务区 */}
              <div
                className={cn(
                  "border-b border-border",
                  // v2.30.9：今天全天区用主色淡底（替代 muted，保持整列一致）
                  col.isToday ? "bg-primary/[0.05]" : "bg-muted/20"
                )}
                style={{ minHeight: ALL_DAY_HEIGHT }}
              >
                {allDay.map((t) => {
                  // v2.6.17：收件箱任务也用 INBOX_COLOR
                  const color = getTaskDisplayColor(t, projectColorMap);
                  return (
                    <button
                      key={t.id}
                      onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
                      className={cn(
                        "mx-0.5 mt-0.5 block w-[calc(100%-4px)] truncate rounded px-1.5 py-0.5 text-left text-[10px] hover:opacity-80",
                        t.status === "done" && "line-through opacity-60"
                      )}
                      style={
                        color
                          ? {
                              backgroundColor: taskBgColor(color),
                              borderLeft: `3px solid ${color}`,
                            }
                          : { backgroundColor: "var(--muted)" }
                      }
                      data-testid={`cal-week-allday-${t.id}`}
                    >
                      {t.title}
                    </button>
                  );
                })}
              </div>
              {/* 15 段时间任务块 */}
              <div className="relative" style={{ height: totalHeight }}>
                {/* 渲染 15 行时段背景线（v2.6.16：可点击创建任务） */}
                {WEEK_TIME_SLOTS.map((slot, idx) => (
                  <div
                    key={idx}
                    data-testid={`cal-week-slot-${col.key}-${idx}`}
                    // v2.6.16：点击空白 slot 区域 → onSlotClick(date, slot)
                    // - onSlotClick 不存在时无 hover/cursor 反馈
                    // - 存在时 hover 加背景色 + cursor-pointer
                    // - 任务块 z-10 在上层 → 点击任务时不触发 onSlotClick
                    onClick={onSlotClick ? () => onSlotClick(col.date, slot) : undefined}
                    className={cn(
                      "border-b border-border/30 last:border-b-0",
                      onSlotClick &&
                        "cursor-pointer transition-colors hover:bg-secondary/30"
                    )}
                    style={{
                      position: "absolute",
                      top: idx * SLOT_HEIGHT,
                      height: SLOT_HEIGHT,
                      left: 0,
                      right: 0,
                    }}
                  />
                ))}
                {(() => {
                  // v2.6.18 重构（T-1069）：用 layoutWeekTasks 计算每个任务的
                  // (rowInSlot, totalRows, hiddenCount)，同 slot 多任务**垂直堆叠**
                  const layouts = layoutWeekTasks(timed, SLOT_HEIGHT);
                  // 收集需要渲染 "+N" 提示的 slot 索引（去重 + 提前计算，避免 .map 副作用）
                  const moreSlots = new Set<number>();
                  for (const l of layouts) {
                    if (l.hiddenCount > 0) moreSlots.add(l.slotIdx);
                  }
                  return (
                    <>
                      {layouts.map((layout) => {
                        const t = layout.task;
                        const time = layout.time;
                        const topOffset = layout.topOffset;
                        const taskHeight = layout.taskHeight;
                        const rowInSlot = layout.rowInSlot;
                        const totalRows = layout.totalRows;
                        const hiddenCount = layout.hiddenCount;
                        // v2.6.17：收件箱任务也用 INBOX_COLOR
                        const color = getTaskDisplayColor(t, projectColorMap);

                        // v2.6.18：垂直堆叠 → 整行宽度
                        // - 单任务（totalRows=3）回退到 left-0.5 right-0.5（保持原视觉）
                        // - 多任务：去掉 left-0.5/right-0.5（已用 rowHeight 均分）
                        const horizontalStyle =
                          totalRows === 3
                            ? {}
                            : { left: 0, right: 0 };

                        return (
                          <button
                            key={t.id}
                            onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
                            className={cn(
                              "absolute cursor-pointer overflow-hidden rounded px-1.5 py-0.5 text-left text-[10px] hover:opacity-90 z-10",
                              totalRows === 3 && "left-0.5 right-0.5",
                              t.status === "done" && "line-through opacity-60"
                            )}
                            style={{
                              top: topOffset,
                              height: Math.max(taskHeight, 14),
                              // v2.6.15 增强：项目色背景（10% 透明）+ 项目色左侧 3px 色条
                              // v2.6.17：收件箱用 taskBgColor 处理（rgb 不加 1A）
                              backgroundColor: color
                                ? taskBgColor(color)
                                : "var(--muted)",
                              borderLeft: color ? `3px solid ${color}` : undefined,
                              ...horizontalStyle,
                            }}
                            title={`${time} · ${t.title}`}
                            data-testid={`cal-week-task-${t.id}`}
                            data-row-in-slot={rowInSlot}
                            data-total-rows={totalRows}
                            data-hidden-count={hiddenCount}
                          >
                            {/* v2.6.15：项目色顶部色块（参考滴答清单"▍" 视觉）
                                v2.6.18：行高变小后顶部色块缩窄到 2px */}
                            {color && (
                              <div
                                className="h-0.5 w-3 rounded-sm"
                                style={{ backgroundColor: color }}
                              />
                            )}
                            <div className="truncate font-medium leading-tight">
                              {t.title}
                            </div>
                          </button>
                        );
                      })}
                      {/* v2.6.18 新增：超出 MAX_WEEK_TASKS_PER_SLOT（3）的 "+N" 提示
                          - 渲染位置：同 slot 第 3 个任务正下方（rowInSlot=3）
                          - 提前用 Set 去重每个 slot 只渲染一次 */}
                      {Array.from(moreSlots).map((slotIdx) => {
                        // 找该 slot 的第一个 layout 读取 hiddenCount / totalRows
                        const ref = layouts.find((l) => l.slotIdx === slotIdx);
                        if (!ref) return null;
                        const rowHeight = SLOT_HEIGHT / ref.totalRows;
                        const moreTopOffset =
                          ref.slotIdx * SLOT_HEIGHT + 3 * rowHeight;
                        return (
                          <div
                            key={`__more_${ref.slotIdx}`}
                            data-testid={`cal-week-more-${col.key}-${ref.slotIdx}`}
                            className="absolute left-0.5 right-0.5 z-10 truncate rounded px-1.5 text-[10px] text-muted-foreground"
                            style={{
                              top: moreTopOffset,
                              height: rowHeight - 2,
                              lineHeight: `${rowHeight - 2}px`,
                            }}
                          >
                            +{ref.hiddenCount}
                          </div>
                        );
                      })}
                    </>
                  );
                })()}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
