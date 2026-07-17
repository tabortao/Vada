/**
 * 标签色板选择器（v2.6.23 T-1076）
 *
 * - 顶部：色系下拉（马卡龙 / 莫兰迪 / 洛可可 / 经典 / 孟菲斯）
 * - 下方：当前色系 8 色网格
 * - 受控 value（hex）+ onChange
 */

import { useState } from "react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { COLOR_PALETTE_GROUPS, COLOR_PALETTE_GROUP_ORDER } from "@/lib/tags";

interface Props {
  value: string;
  onChange: (color: string) => void;
  className?: string;
}

export function ColorPalettePicker({ value, onChange, className }: Props) {
  // 当前色系（推断 or 显式状态）
  const [groupKey, setGroupKey] = useState<string>(() => detectGroup(value));
  const colors = COLOR_PALETTE_GROUPS[groupKey] ?? COLOR_PALETTE_GROUPS.macaron;

  return (
    <div className={cn("space-y-2", className)} data-testid="color-palette-picker">
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">色系</span>
        <Select value={groupKey} onValueChange={setGroupKey}>
          <SelectTrigger className="h-7 w-[140px] text-xs" data-testid="color-group-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COLOR_PALETTE_GROUP_ORDER.map((g) => (
              <SelectItem key={g.key} value={g.key} className="text-xs">
                {g.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-8 gap-1.5" data-testid="color-grid">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            className={cn(
              "h-6 w-6 rounded-md border transition-all hover:scale-110",
              value === c ? "ring-2 ring-primary ring-offset-1" : "border-border/50",
            )}
            style={{ backgroundColor: c }}
            title={c}
            data-testid={`color-swatch-${c}`}
            aria-label={`选择颜色 ${c}`}
          />
        ))}
      </div>
    </div>
  );
}

/** 推断当前颜色所属色系 */
function detectGroup(hex: string): string {
  for (const [key, list] of Object.entries(COLOR_PALETTE_GROUPS)) {
    if (list.includes(hex)) return key;
  }
  return "macaron";
}
