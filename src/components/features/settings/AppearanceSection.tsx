/**
 * 主题与外观设置卡片（v2.7.10 拆分）
 *
 * - 主题切换：浅色 / 深色 / 跟随系统
 * - 主色：4 个 preset（蓝紫 / 橙黄 / 薄荷绿 / 珊瑚红）+ 自定义 hex
 *   自定义主色会动态写入 CSS 变量 --primary 与 --ring
 *
 * v2.7.10：从 src/routes/Settings.tsx 拆出，行为完全保留。
 */
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

const ACCENT_PRESETS = [
  { name: "蓝紫", value: "#5B5BD6" },
  { name: "橙黄", value: "#F59E0B" },
  { name: "薄荷绿", value: "#10B981" },
  { name: "珊瑚红", value: "#F87171" },
];

interface Props {
  theme: "light" | "dark" | "system";
  onThemeChange: (t: "light" | "dark" | "system") => void;
  accentColor: string;
  onAccentChange: (v: string) => void;
}

export function AppearanceSection({ theme, onThemeChange, accentColor, onAccentChange }: Props) {
  function applyAccent(hex: string) {
    onAccentChange(hex);
    // 动态写 CSS 变量
    const root = document.documentElement;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2 / 255;
    const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1)) / 255;
    const h =
      max === min
        ? 0
        : max === r
        ? ((g - b) / (max - min)) % 6
        : max === g
        ? (b - r) / (max - min) + 2
        : (r - g) / (max - min) + 4;
    const H = ((h * 60 + 360) % 360) | 0;
    const S = (s * 100) | 0;
    const L = (l * 100) | 0;
    root.style.setProperty("--primary", `${H} ${S}% ${L}%`);
    root.style.setProperty("--ring", `${H} ${S}% ${L}%`);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          主题与外观
        </CardTitle>
        <CardDescription>调整 Vada 的视觉风格</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-xs">主题</Label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(["light", "dark", "system"] as const).map((t) => (
              <button
                key={t}
                onClick={() => onThemeChange(t)}
                className={cn(
                  "rounded-md border px-3 py-2 text-xs transition-colors",
                  theme === t
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card hover:bg-secondary"
                )}
              >
                {t === "light" ? "浅色" : t === "dark" ? "深色" : "跟随系统"}
              </button>
            ))}
          </div>
        </div>
        <Separator />
        <div>
          <Label className="text-xs">主色</Label>
          <div className="mt-2 flex items-center gap-2">
            {ACCENT_PRESETS.map((p) => (
              <button
                key={p.value}
                onClick={() => applyAccent(p.value)}
                title={p.name}
                className={cn(
                  "h-8 w-8 rounded-md border-2 transition-all",
                  accentColor === p.value
                    ? "border-foreground scale-110"
                    : "border-transparent hover:scale-105"
                )}
                style={{ background: p.value }}
              />
            ))}
            <div className="ml-2 flex items-center gap-1">
              <Input
                value={accentColor}
                onChange={(e) => applyAccent(e.target.value)}
                placeholder="#5B5BD6"
                className="h-8 w-28 text-mono text-xs"
                maxLength={7}
              />
            </div>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            当前主色将实时应用到主按钮、激活状态、聚焦环等元素
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
