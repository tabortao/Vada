/**
 * FilterSelector 组件
 *
 * 任务筛选选择器（受控组件，v2.6.20 T-1071 改造）。
 * 4 个分组：状态、优先级、仅逾期、仅收藏。
 * - 状态组：动态从 task_statuses 字典拉取（useTaskStatusOptions）
 * - 优先级组：固定 4 档
 * - 逾期/收藏 是开关
 *
 * 每组是「互斥单选」：状态/优先级 单选可取消；逾期/收藏 是开关。
 *
 * v2.30.7（用户反馈）：新增 `iconOnly`，任务台右上角只显示图标（当前筛选通过 title / aria-label 表达），
 * 点击图标打开菜单；默认 false 保持旧外观。
 */
import { Filter, AlertCircle, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";
import { useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { PRIORITY_COLORS } from "@/lib/format";
import type { TaskExtraFilter } from "@/lib/filter";

interface Props {
  value: TaskExtraFilter;
  onChange: (next: TaskExtraFilter) => void;
  className?: string;
  /** 仅显示图标（不显示当前筛选文字）；默认 false 保持旧外观 */
  iconOnly?: boolean;
}

/** 优先级档位：0=P0 紧急 → 3=P3 低 */
const PRIORITY_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "P0" },
  { value: 1, label: "P1" },
  { value: 2, label: "P2" },
  { value: 3, label: "P3" },
];

/** 触发器文本：当前筛选的简短摘要 */
function buildTriggerLabel(
  v: TaskExtraFilter,
  statusLabel: (val: string) => string,
): string {
  const parts: string[] = [];
  if (v.status) {
    parts.push(statusLabel(v.status));
  }
  if (v.priority !== undefined) {
    parts.push(`P${v.priority}`);
  }
  if (v.overdueOnly) parts.push("逾期");
  if (v.favoriteOnly) parts.push("收藏");
  return parts.length > 0 ? `筛选 · ${parts.join(" / ")}` : "筛选";
}

export function FilterSelector({ value, onChange, className, iconOnly }: Props) {
  const statusOptions = useTaskStatusOptions();
  // 用 value → label 查表；找不到就显示原 value
  const labelFor = (val: string) =>
    statusOptions.find((s) => s.value === val)?.label ?? val;
  const triggerLabel = buildTriggerLabel(value, labelFor);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size={iconOnly ? "icon" : "sm"}
          className={cn(iconOnly ? "h-8 w-8" : "gap-1", className)}
          aria-label={iconOnly ? triggerLabel : "筛选"}
          title={iconOnly ? triggerLabel : undefined}
          data-testid={iconOnly ? "list-filter-select" : undefined}
        >
          <Filter className={cn(iconOnly ? "h-3.5 w-3.5" : "h-3 w-3")} />
          {!iconOnly && triggerLabel}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>状态</DropdownMenuLabel>
        {statusOptions.length === 0 ? (
          <div className="px-2 py-1 text-[10px] text-muted-foreground">加载中…</div>
        ) : (
          statusOptions.map((s) => (
            <DropdownMenuCheckboxItem
              key={s.value}
              checked={value.status === s.value}
              onCheckedChange={() => {
                const next: TaskExtraFilter = { ...value };
                if (value.status === s.value) {
                  delete next.status;
                } else {
                  next.status = s.value;
                }
                onChange(next);
              }}
              data-testid={`filter-status-${s.value}`}
            >
              {s.icon && !s.icon.startsWith("lucide:") ? (
                <span className="mr-1 text-sm leading-none">{s.icon}</span>
              ) : (
                <span
                  className="mr-1 h-2 w-2 rounded-full"
                  style={{ background: s.color }}
                />
              )}
              {s.label}
            </DropdownMenuCheckboxItem>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>优先级</DropdownMenuLabel>
        {PRIORITY_OPTIONS.map((p) => (
          <DropdownMenuCheckboxItem
            key={p.value}
            checked={value.priority === p.value}
            onCheckedChange={() => {
              const next: TaskExtraFilter = { ...value };
              if (value.priority === p.value) {
                delete next.priority;
              } else {
                next.priority = p.value;
              }
              onChange(next);
            }}
          >
            {/* v2.23.0：优先级彩色圆点（与任务优先级颜色一致） */}
            <span
              className="mr-1.5 h-2 w-2 rounded-full"
              style={{ background: PRIORITY_COLORS[p.value] }}
            />
            {p.label}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={!!value.overdueOnly}
          onCheckedChange={() => {
            const next: TaskExtraFilter = { ...value };
            if (next.overdueOnly) delete next.overdueOnly;
            else next.overdueOnly = true;
            onChange(next);
          }}
        >
          {/* v2.23.0：仅逾期图标 */}
          <AlertCircle className="mr-1.5 h-3 w-3" />
          仅逾期
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={!!value.favoriteOnly}
          onCheckedChange={() => {
            const next: TaskExtraFilter = { ...value };
            if (next.favoriteOnly) delete next.favoriteOnly;
            else next.favoriteOnly = true;
            onChange(next);
          }}
        >
          {/* v2.23.0：仅收藏图标 */}
          <Star className="mr-1.5 h-3 w-3" />
          仅收藏
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
