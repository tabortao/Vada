/**
 * TimelineGroupHeader 时间轴分组标题行（v2.30.7）
 *
 * 分组模式下插入在每个分组的任务行之前：
 * - 左侧固定列（sticky）显示分组名 + 任务数，横向滚动时与任务信息列一起固定；
 * - 右侧空白区域铺满整条画布宽度（左列 + 小数天补齐 + 日期网格），用于视觉分隔分组。
 *
 * 由 [TimelineView](./TimelineView.tsx) 在 `groupBy !== "none"` 时渲染；
 * 分组计算在 [lib/timelineGroup.ts](../../../lib/timelineGroup.ts)。
 */
import { TIMELINE_LEFT_WIDTH } from "@/lib/timeline";

interface Props {
  /** 分组唯一键（用于 testid 定位） */
  groupKey: string;
  label: string;
  count: number;
  /** 日期网格右移量（与表头 / 任务行保持一致） */
  padLeft: number;
  /** 日期网格总宽度 = 天数 × 日宽 */
  daysWidth: number;
}

export function TimelineGroupHeader({ groupKey, label, count, padLeft, daysWidth }: Props) {
  return (
    <div
      className="flex h-8 border-b border-border bg-muted/40"
      data-testid={`timeline-group-${groupKey}`}
    >
      <div
        className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-border bg-muted/60 px-3"
        style={{ width: TIMELINE_LEFT_WIDTH }}
      >
        <span className="min-w-0 truncate text-xs font-semibold" title={label}>
          {label}
        </span>
        <span
          className="shrink-0 rounded-full bg-background px-1.5 text-[10px] leading-4 text-muted-foreground"
          data-testid={`timeline-group-count-${groupKey}`}
        >
          {count}
        </span>
      </div>
      <div aria-hidden className="shrink-0" style={{ width: padLeft + daysWidth }} />
    </div>
  );
}
