import { Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ENERGY_COLORS, ENERGY_LABELS } from "@/types/energy";
import { cn } from "@/lib/cn";

interface Props {
  /** 当前选中值 */
  value: number;
  /** 选中回调 */
  onChange: (v: number) => void;
  /** 备注 */
  note?: string;
  onNoteChange?: (v: string) => void;
  /** 自定义类名 */
  className?: string;
  /** 提交回调（保存按钮） */
  onSubmit?: () => void;
  /** 是否正在保存 */
  isSubmitting?: boolean;
  /** 提交按钮文本 */
  submitLabel?: string;
  /** 标题（默认「能量自评」） */
  title?: string;
}

/**
 * 能量自评组件
 *
 * 提供 1-10 档按钮（每档用对应颜色 + 标签提示），
 * 可选备注输入，点击保存按钮触发 onSubmit。
 */
export function EnergySlider({
  value,
  onChange,
  note = "",
  onNoteChange,
  className,
  onSubmit,
  isSubmitting = false,
  submitLabel = "保存",
  title = "能量自评",
}: Props) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Zap className="h-4 w-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pb-4">
        {/* 1-10 按钮网格 */}
        <div className="grid grid-cols-5 gap-1.5" data-testid="energy-grid">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
            const isActive = n === value;
            const color = ENERGY_COLORS[n];
            return (
              <button
                key={n}
                type="button"
                onClick={() => onChange(n)}
                data-testid={`energy-option-${n}`}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-md border py-1.5 text-xs font-medium transition-all",
                  isActive
                    ? "scale-105 border-transparent text-white shadow-soft"
                    : "border-border text-muted-foreground hover:border-current hover:text-foreground"
                )}
                style={
                  isActive
                    ? { backgroundColor: color, color: "#fff" }
                    : undefined
                }
              >
                <span className="text-sm font-semibold">{n}</span>
                <span className="text-[10px] opacity-80">{ENERGY_LABELS[n]}</span>
              </button>
            );
          })}
        </div>

        {/* 当前选中值显示 */}
        <div
          className="rounded-md bg-secondary/40 px-3 py-2 text-center"
          data-testid="energy-display"
        >
          <span className="text-xs text-muted-foreground">当前选择</span>
          <div
            className="mt-0.5 text-2xl font-bold tabular-nums"
            style={{ color: ENERGY_COLORS[value] }}
          >
            {value}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {ENERGY_LABELS[value]}
          </div>
        </div>

        {/* 备注（可选） */}
        {onNoteChange && (
          <Textarea
            data-testid="energy-note"
            value={note}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder="补充说明（可选）"
            className="min-h-[60px] text-xs"
          />
        )}

        {/* 保存按钮（可选） */}
        {onSubmit && (
          <Button
            size="sm"
            className="w-full"
            onClick={onSubmit}
            disabled={isSubmitting}
            data-testid="energy-submit"
          >
            {submitLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
