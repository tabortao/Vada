/**
 * FilterSelector 组件
 *
 * 任务筛选选择器（受控组件）。
 * 4 个分组：状态、优先级、仅逾期、仅收藏。
 * 每组是「互斥单选」：状态/优先级 单选可取消；逾期/收藏 是开关。
 */
import { Filter } from "lucide-react";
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
import { TASK_STATUS_LABELS } from "@/lib/format";
import type { TaskExtraFilter } from "@/lib/filter";

interface Props {
  value: TaskExtraFilter;
  onChange: (next: TaskExtraFilter) => void;
  className?: string;
}

/** 优先级档位：0=P0 紧急 → 3=P3 低 */
const PRIORITY_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "P0" },
  { value: 1, label: "P1" },
  { value: 2, label: "P2" },
  { value: 3, label: "P3" },
];

/** 触发器文本：当前筛选的简短摘要 */
function buildTriggerLabel(v: TaskExtraFilter): string {
  const parts: string[] = [];
  if (v.status) {
    parts.push(TASK_STATUS_LABELS[v.status] ?? v.status);
  }
  if (v.priority !== undefined) {
    parts.push(`P${v.priority}`);
  }
  if (v.overdueOnly) parts.push("逾期");
  if (v.favoriteOnly) parts.push("收藏");
  return parts.length > 0 ? `筛选 · ${parts.join(" / ")}` : "筛选";
}

export function FilterSelector({ value, onChange, className }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn("gap-1", className)}
          aria-label="筛选"
        >
          <Filter className="h-3 w-3" />
          {buildTriggerLabel(value)}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>状态</DropdownMenuLabel>
        {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
          <DropdownMenuCheckboxItem
            key={k}
            checked={value.status === k}
            onCheckedChange={() => {
              const next: TaskExtraFilter = { ...value };
              if (value.status === k) {
                delete next.status;
              } else {
                next.status = k;
              }
              onChange(next);
            }}
          >
            {label}
          </DropdownMenuCheckboxItem>
        ))}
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
          仅收藏
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
