/**
 * TimelineGroupSelector 时间轴分组选择器（v2.30.7）
 *
 * 时间轴工具栏的分组维度下拉菜单：不分组（默认）/ 按项目 / 按优先级 / 按状态 / 按标签。
 *
 * 为什么不复用列表视图的 [GroupSelector](./GroupSelector.tsx)：
 * - 列表视图只有 4 个维度（none / project / status / priority），时间轴额外支持「按标签」；
 * - 两个视图的分组状态互相独立（时间轴默认「不分组」，且不持久化到 settings），
 *   共用同一组件会让「仅列表视图生效」等提示语义混乱。
 *
 * 视觉风格与 GroupSelector / SortSelector 保持一致；受控组件，由 [TimelineView](./TimelineView.tsx) 持有状态。
 * v2.30.7（用户反馈）：触发器只显示图标，当前分组通过 title / aria-label 表达，点击图标打开菜单。
 */
import { Group } from "lucide-react";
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
import type { TimelineGroupKey } from "@/lib/timelineGroup";

interface Props {
  value: TimelineGroupKey;
  onChange: (next: TimelineGroupKey) => void;
  className?: string;
}

/** 分组维度顺序（即菜单位置）与中文标签 */
const KEY_LABELS: Record<TimelineGroupKey, string> = {
  none: "不分组",
  project: "按项目",
  priority: "按优先级",
  status: "按状态",
  tag: "按标签",
};

export function TimelineGroupSelector({ value, onChange, className }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className={cn("h-8 w-8", className)}
          aria-label={`时间轴分组：${KEY_LABELS[value]}`}
          title={`分组：${KEY_LABELS[value]}`}
          data-testid="timeline-group-select"
        >
          <Group className="h-3.5 w-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>分组方式</DropdownMenuLabel>
        {(Object.keys(KEY_LABELS) as TimelineGroupKey[]).map((k) => (
          <DropdownMenuCheckboxItem
            key={k}
            checked={value === k}
            onCheckedChange={() => onChange(k)}
            data-testid={`timeline-group-option-${k}`}
          >
            {KEY_LABELS[k]}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <div className="px-2 py-1 text-[10px] text-muted-foreground">
          仅时间轴视图生效，默认不分组
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
