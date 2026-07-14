/**
 * CalendarWeekView 组件（v2.6.12 / T-1061 / v2.6.13 增强 / v2.6.15 重构 / v2.6.16 增强）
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
 *   - 底部：时间范围（如 "8:30 - 9:30"）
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
 */
import { useMemo } from "react";
import {
  buildWeekColumns,
  dateKey,
  hhmmToSlot,
  isoWeekNumber,
  startOfWeek,
  taskTimeKey,
  WEEK_TIME_SLOTS,
  type WeekTimeSlot,
} from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";
import { getProjectDisplayColor } from "@/lib/projectColors";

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
}

/** 每个 slot 行高（像素）—— 1 行 = 1 个 slot，v2.6.15 增强 */
const SLOT_HEIGHT = 56;
/** 全天任务区域高度（像素） */
const ALL_DAY_HEIGHT = 32;

/**
 * 任务结束时间（分钟数）—— 用于显示 "8:30 - 9:30"
 *
 * v2.6.15：暂时默认 1 小时。后续 T-1065 计划让用户可设置任务时长（小时 + 分钟），
 * 然后这里就能从 task 字段读取真实结束时间。
 */
function calcEndMinutes(t: Task, startMinutes: number): number {
  // 默认 1 小时
  return startMinutes + 60;
}

/**
 * 格式化分钟数为 "HH:mm"
 */
function formatMinutes(totalMinutes: number): string {
  const wrappedMinutes = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hh = Math.floor(wrappedMinutes / 60);
  const mm = wrappedMinutes % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function CalendarWeekView({
  cursor,
  tasks,
  projects,
  onEdit,
  onOpenDetail,
  onSlotClick,
}: Props) {
  const weekStart = useMemo(() => startOfWeek(cursor), [cursor]);
  const cols = useMemo(() => buildWeekColumns(weekStart, tasks), [weekStart, tasks]);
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
      <div className="grid grid-cols-[80px_repeat(7,1fr)] flex-shrink-0 border-b border-border bg-muted/30">
        <div className="border-r border-border px-2 py-1.5 text-center text-[10px] text-muted-foreground">
          {weekNum}周
        </div>
        {cols.map((col) => (
          <div
            key={col.key}
            className="border-r border-border px-2 py-1 text-center last:border-r-0"
            data-testid={`cal-week-header-${col.key}`}
          >
            <div className="text-[10px] text-muted-foreground">{col.weekdayLabel}</div>
            <div
              className={cn(
                "mt-0.5 text-sm font-medium",
                col.isToday &&
                  "mx-auto inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground"
              )}
            >
              {col.date.getDate()}
            </div>
          </div>
        ))}
      </div>

      {/* 主体：左侧 15 段时间轴 + 7 列任务块 */}
      <div className="grid flex-1 grid-cols-[80px_repeat(7,1fr)] overflow-y-auto">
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
              className="relative border-r border-border last:border-r-0"
              data-testid={`cal-week-col-${col.key}`}
            >
              {/* 全天任务区 */}
              <div
                className="border-b border-border bg-muted/20"
                style={{ minHeight: ALL_DAY_HEIGHT }}
              >
                {allDay.map((t) => {
                  const color = t.project_id ? projectColorMap.get(t.project_id) : undefined;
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
                          ? { backgroundColor: `${color}1A`, borderLeft: `3px solid ${color}` }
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
                {timed.map((t) => {
                  const time = taskTimeKey(t);
                  if (!time) return null;
                  const slotInfo = hhmmToSlot(time);
                  if (!slotInfo) return null;
                  const slot = WEEK_TIME_SLOTS[slotInfo.slotIdx];
                  // 任务块在该 slot 内的 top 偏移（按 slot 内分钟等比）
                  const slotDuration = (slot.endHour - slot.startHour) * 60;
                  const minuteRatio = slotInfo.minuteOffset / slotDuration;
                  // 注意：合并段（00-07、21-24）的 slotDuration 与实际可视高度不匹配，
                  // 所以 top 偏移需要按"实际显示高度"重新计算
                  // 但我们设计的是"统一 1 行高"（SLOT_HEIGHT），所以 1 行内的偏移 = minuteRatio * SLOT_HEIGHT
                  // 跨 slot 任务：暂时不实现，截到当前 slot
                  const topOffset = slotInfo.slotIdx * SLOT_HEIGHT + minuteRatio * SLOT_HEIGHT;
                  // 任务时长：默认 1 小时（60 分钟），换算为 slot 行高
                  const taskDurationSlots = 60 / 60; // 默认 1 小时 = 1 slot
                  const taskHeight = taskDurationSlots * SLOT_HEIGHT - 4; // 减 4px 留出间隔
                  const color = t.project_id ? projectColorMap.get(t.project_id) : undefined;

                  // 任务开始/结束时间（用于显示 "8:30 - 9:30"）
                  const [hhStr, mmStr] = time.split(":");
                  const startMinutes = parseInt(hhStr, 10) * 60 + parseInt(mmStr, 10);
                  const endMinutes = calcEndMinutes(t, startMinutes);
                  const timeRange = `${time} - ${formatMinutes(endMinutes)}`;

                  return (
                    <button
                      key={t.id}
                      onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
                      className={cn(
                        "absolute left-0.5 right-0.5 cursor-pointer overflow-hidden rounded px-1.5 py-1 text-left text-[10px] hover:opacity-90 z-10",
                        t.status === "done" && "line-through opacity-60"
                      )}
                      style={{
                        top: topOffset,
                        height: Math.max(taskHeight, 24),
                        // v2.6.15 增强：项目色背景（10% 透明）+ 项目色左侧 3px 色条
                        backgroundColor: color ? `${color}1A` : "var(--muted)",
                        borderLeft: color ? `3px solid ${color}` : undefined,
                      }}
                      title={`${timeRange} · ${t.title}`}
                      data-testid={`cal-week-task-${t.id}`}
                    >
                      {/* v2.6.15：项目色顶部色块（参考滴答清单"▍" 视觉） */}
                      {color && (
                        <div
                          className="mb-0.5 h-1 w-3 rounded-sm"
                          style={{ backgroundColor: color }}
                        />
                      )}
                      <div className="truncate font-medium leading-tight">{t.title}</div>
                      <div className="text-[9px] text-muted-foreground leading-tight">
                        {timeRange}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
