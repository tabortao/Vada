/**
 * SortSelector 组件
 *
 * 任务排序选择器（按下拉菜单形式）。
 * 触发器显示当前 key + order；菜单内分别切换 key 与 order。
 *
 * 设计要点：
 * - 受控组件（value + onChange），便于父组件持久化到 URL / store
 * - 三个排序键：截止日期、优先级、创建时间
 * - 两个排序方向：升序、降序
 */
import { ArrowUpDown } from "lucide-react";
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
import type { SortKey, SortOrder } from "@/lib/sort";

export interface SortSelectorValue {
  key: SortKey;
  order: SortOrder;
}

interface Props {
  value: SortSelectorValue;
  onChange: (next: SortSelectorValue) => void;
  className?: string;
}

/** key → 中文标签（v2.20.0：manual 放在首位作为默认） */
const KEY_LABELS: Record<SortKey, string> = {
  manual: "手动排序",
  due_date: "按截止日期",
  priority: "按优先级",
  created_at: "按创建时间",
};

/** order → 中文标签 */
const ORDER_LABELS: Record<SortOrder, string> = {
  asc: "升序",
  desc: "降序",
};

export function SortSelector({ value, onChange, className }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn("gap-1", className)}
          aria-label="排序"
        >
          <ArrowUpDown className="h-3 w-3" />
          {KEY_LABELS[value.key]} · {ORDER_LABELS[value.order]}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>排序键</DropdownMenuLabel>
        {(Object.keys(KEY_LABELS) as SortKey[]).map((k) => (
          <DropdownMenuCheckboxItem
            key={k}
            checked={value.key === k}
            onCheckedChange={() => onChange({ key: k, order: value.order })}
          >
            {KEY_LABELS[k]}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>方向</DropdownMenuLabel>
        {(Object.keys(ORDER_LABELS) as SortOrder[]).map((o) => (
          <DropdownMenuCheckboxItem
            key={o}
            checked={value.order === o}
            onCheckedChange={() => onChange({ key: value.key, order: o })}
          >
            {ORDER_LABELS[o]}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
