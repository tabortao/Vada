/**
 * ColorPicker 颜色选择器（v2.6.20 新增）
 *
 * 紧凑内联颜色选择器：
 * - 调色板（PROJECT_COLOR_PALETTE 10 色）
 * - 自定义 hex 输入框
 * - 当前颜色预览
 *
 * 用法：受控组件，value=hex 字符串，onChange 通知颜色变化。
 */
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Check } from "lucide-react";
import { PROJECT_COLOR_PALETTE } from "@/lib/projectColors";
import { cn } from "@/lib/cn";

interface Props {
  value: string;
  onChange: (v: string) => void;
  onClose?: () => void;
  /** 紧凑模式：仅显示 6 色 + hex 输入；默认 10 色 */
  compact?: boolean;
}

/** 规范化 hex 颜色（输入转 #RRGGBB；无法解析时返回 null） */
export function normalizeHex(s: string): string | null {
  const c = s.trim();
  if (!c) return null;
  // #rgb → #rrggbb
  if (/^#[0-9a-fA-F]{3}$/.test(c)) {
    const r = c[1];
    const g = c[2];
    const b = c[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(c)) {
    return c.toLowerCase();
  }
  return null;
}

export function ColorPicker({ value, onChange, onClose, compact }: Props) {
  const palette = compact
    ? PROJECT_COLOR_PALETTE.slice(0, 6)
    : PROJECT_COLOR_PALETTE;
  const [hex, setHex] = useState(value);
  const safeValue = normalizeHex(value) ?? value;

  return (
    <div
      className="rounded-md border border-border bg-card p-2 shadow-sm"
      data-testid="color-picker"
    >
      <div className="flex flex-wrap gap-1.5">
        {palette.map((c) => {
          const active = normalizeHex(c) === safeValue;
          return (
            <button
              key={c}
              type="button"
              onClick={() => onChange(c)}
              className={cn(
                "relative h-6 w-6 rounded-full border-2 transition-all hover:scale-110",
                active
                  ? "border-foreground ring-2 ring-primary ring-offset-1"
                  : "border-transparent",
              )}
              style={{ background: c }}
              title={c}
              data-testid={`color-picker-swatch-${c.replace("#", "")}`}
              aria-label={`选择颜色 ${c}`}
            >
              {active && (
                <Check
                  className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 text-background drop-shadow"
                  style={{ filter: "drop-shadow(0 0 1px rgba(0,0,0,0.5))" }}
                />
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        <span
          className="h-5 w-5 flex-shrink-0 rounded border border-border"
          style={{ background: safeValue }}
          data-testid="color-picker-preview"
        />
        <Input
          value={hex}
          onChange={(e) => {
            setHex(e.target.value);
            const n = normalizeHex(e.target.value);
            if (n) onChange(n);
          }}
          onBlur={() => {
            const n = normalizeHex(hex);
            if (n) setHex(n);
          }}
          placeholder="#5B5BD6"
          className="h-7 flex-1 font-mono text-[11px]"
          data-testid="color-picker-hex-input"
        />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border bg-secondary/50 px-2 py-1 text-[11px] hover:bg-secondary"
            data-testid="color-picker-close"
          >
            完成
          </button>
        )}
      </div>
    </div>
  );
}
