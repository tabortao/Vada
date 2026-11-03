/**
 * TimelineToolbar 时间轴工具栏（v2.30.5）
 *
 * 搜索 + 筛选胶囊（全部 / 逾期 / 进行中 / 已完成 / 今日到期）+ 优先级 + 「回到今天」+ 分组 + 排序。
 * 由 [TimelineView.tsx](./TimelineView.tsx) 调用，自身不持有筛选 / 分组状态（受控组件）。
 */
import { CalendarDays, Search } from "lucide-react";
import { SortSelector } from "@/components/features/tasks/SortSelector";
import { TimelineGroupSelector } from "@/components/features/tasks/TimelineGroupSelector";
import type { SortKey, SortOrder } from "@/lib/sort";
import type { TimelineGroupKey } from "@/lib/timelineGroup";
import { cn } from "@/lib/cn";
import {
  TIMELINE_FILTER_OPTIONS,
  type TimelineFilterKey,
} from "@/lib/timeline";

interface Props {
  tasksTotal: number;
  filteredTotal: number;
  counts: Record<TimelineFilterKey, number>;
  filter: TimelineFilterKey;
  keyword: string;
  priority: number | "all";
  sort: { key: SortKey; order: SortOrder };
  /** v2.30.7：分组维度（默认 none = 不分组） */
  groupBy: TimelineGroupKey;
  onFilterChange: (key: TimelineFilterKey) => void;
  onKeywordChange: (keyword: string) => void;
  onPriorityChange: (priority: number | "all") => void;
  onGroupChange: (groupBy: TimelineGroupKey) => void;
  onSortChange: (next: { key: SortKey; order: SortOrder }) => void;
  /** 把今天列重新滚动到视口中间（可选，视图未提供时按钮不生效） */
  onJumpToday?: () => void;
}

/** 筛选胶囊组 */
function FilterChips({
  value,
  counts,
  onChange,
}: {
  value: TimelineFilterKey;
  counts: Record<TimelineFilterKey, number>;
  onChange: (key: TimelineFilterKey) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="时间轴筛选">
      {TIMELINE_FILTER_OPTIONS.map((opt) => {
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            aria-pressed={active}
            data-testid={`timeline-filter-${opt.key}`}
            onClick={() => onChange(opt.key)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-muted-foreground hover:bg-secondary",
            )}
          >
            {opt.label}
            <span
              className={cn(
                "rounded-full px-1 text-[10px]",
                active ? "bg-white/20" : "bg-secondary",
              )}
            >
              {counts[opt.key] ?? 0}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function TimelineToolbar({
  tasksTotal,
  filteredTotal,
  counts,
  filter,
  keyword,
  priority,
  sort,
  groupBy,
  onFilterChange,
  onKeywordChange,
  onPriorityChange,
  onGroupChange,
  onSortChange,
  onJumpToday,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
          placeholder="搜索任务名或标签…"
          data-testid="timeline-search"
          className="h-8 w-56 rounded-md border border-border bg-background pl-7 pr-2 text-xs outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <FilterChips value={filter} counts={counts} onChange={onFilterChange} />

      <select
        value={priority === "all" ? "all" : String(priority)}
        onChange={(e) =>
          onPriorityChange(e.target.value === "all" ? "all" : Number(e.target.value))
        }
        aria-label="优先级筛选"
        data-testid="timeline-priority"
        className="h-8 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground"
      >
        <option value="all">全部优先级</option>
        <option value="0">P0 紧急</option>
        <option value="1">P1 高</option>
        <option value="2">P2 中</option>
        <option value="3">P3 低</option>
      </select>

      <button
        type="button"
        onClick={() => onJumpToday?.()}
        data-testid="timeline-jump-today"
        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary"
        title="把今天列滚动到时间轴中间"
      >
        <CalendarDays className="h-3.5 w-3.5" />
        今天
      </button>

      <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
        <span data-testid="timeline-count">
          筛选 {filteredTotal} · 共 {tasksTotal}
        </span>
        <TimelineGroupSelector value={groupBy} onChange={onGroupChange} />
        <SortSelector value={sort} onChange={onSortChange} />
      </div>
    </div>
  );
}
