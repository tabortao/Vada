/**
 * GroupSelector 组件（v2.27.0）
 *
 * 任务台列表视图的分组选择器（按下拉菜单形式）。
 * 触发器显示当前分组方式；菜单内 4 选 1（互斥单选）。
 *
 * 设计要点：
 * - 受控组件（value + onChange），由父组件 Tasks.tsx 持久化到 settings
 * - 镜像 [SortSelector](./SortSelector.tsx) / [FilterSelector](./FilterSelector.tsx) 的视觉风格
 * - 仅在「列表」视图模式显示（看板 / 项目视图各有自己的组织方式）
 * - 4 个选项：无分组 / 项目 / 状态 / 优先级
 * - `iconOnly`（v2.30.7，用户反馈）：列表视图右上角只显示图标，当前分组通过 title / aria-label 表达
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
import type { TaskGroupKey } from "@/lib/groupBy";

interface Props {
  value: TaskGroupKey;
  onChange: (next: TaskGroupKey) => void;
  className?: string;
  /** 仅显示图标（不显示当前分组文字）；默认 false 保持旧外观 */
  iconOnly?: boolean;
}

/** key → 中文标签 */
const KEY_LABELS: Record<TaskGroupKey, string> = {
  none: "无分组",
  project: "按项目",
  status: "按状态",
  priority: "按优先级",
};

export function GroupSelector({ value, onChange, className, iconOnly }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size={iconOnly ? "icon" : "sm"}
          className={cn(iconOnly ? "h-8 w-8" : "gap-1", className)}
          aria-label={iconOnly ? `分组：${KEY_LABELS[value]}` : "分组"}
          title={iconOnly ? `分组：${KEY_LABELS[value]}` : undefined}
          data-testid={iconOnly ? "list-group-select" : undefined}
        >
          <Group className={cn(iconOnly ? "h-3.5 w-3.5" : "h-3 w-3")} />
          {!iconOnly && KEY_LABELS[value]}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>分组方式</DropdownMenuLabel>
        {(Object.keys(KEY_LABELS) as TaskGroupKey[]).map((k) => (
          <DropdownMenuCheckboxItem
            key={k}
            checked={value === k}
            onCheckedChange={() => onChange(k)}
            data-testid={`group-selector-${k}`}
          >
            {KEY_LABELS[k]}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <div className="px-2 py-1 text-[10px] text-muted-foreground">
          仅列表视图生效
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
