/**
 * TimelinePrioritySelector 时间轴优先级筛选器（v2.30.7）
 *
 * 用户反馈：时间轴工具栏进一步精简 —— 优先级筛选移到分组图标左侧，只保留一个图标，
 * 点击图标即可按优先级筛选（全部 / P0 / P1 / P2 / P3）。
 *
 * 与旧 `<select>` 的差异：
 * - 触发器为纯图标按钮（`Flag`），当前值通过 `title` / `aria-label` 表达
 *   （如「优先级筛选：P0 紧急」），不占工具栏横向空间；
 * - 菜单项带优先级色点，与列表视图 `FilterSelector` 的优先级分组一致。
 *
 * 受控组件，由 [TimelineView](./TimelineView.tsx) 持有 `priority` 状态。
 */
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";
import { PRIORITY_COLORS, PRIORITY_LABELS } from "@/lib/format";

interface Props {
  value: number | "all";
  onChange: (next: number | "all") => void;
  className?: string;
}

/** 当前筛选的中文描述（title / aria-label 用） */
function currentLabel(value: number | "all"): string {
  return value === "all" ? "全部优先级" : PRIORITY_LABELS[value] ?? `P${value}`;
}

export function TimelinePrioritySelector({ value, onChange, className }: Props) {
  const label = currentLabel(value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className={cn("h-8 w-8", className)}
          aria-label={`优先级筛选：${label}`}
          title={`优先级筛选：${label}`}
          data-testid="timeline-priority"
        >
          <Flag
            className="h-3.5 w-3.5"
            style={value === "all" ? undefined : { color: PRIORITY_COLORS[value] }}
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel>优先级</DropdownMenuLabel>
        <DropdownMenuCheckboxItem
          checked={value === "all"}
          onCheckedChange={() => onChange("all")}
          data-testid="timeline-priority-option-all"
        >
          全部优先级
        </DropdownMenuCheckboxItem>
        {[0, 1, 2, 3].map((p) => (
          <DropdownMenuCheckboxItem
            key={p}
            checked={value === p}
            onCheckedChange={() => onChange(p)}
            data-testid={`timeline-priority-option-${p}`}
          >
            <span
              className="mr-1.5 h-2 w-2 rounded-full"
              style={{ background: PRIORITY_COLORS[p] }}
            />
            {PRIORITY_LABELS[p]}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
