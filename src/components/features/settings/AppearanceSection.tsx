/**
 * 主题与外观设置卡片（v2.7.10 拆分 / v2.11.7 扩展）
 *
 * - 主题切换：浅色 / 深色 / 跟随系统
 * - 主色：4 个 preset（蓝紫 / 橙黄 / 薄荷绿 / 珊瑚红）+ 自定义 hex
 *   自定义主色会动态写入 CSS 变量 --primary 与 --ring
 * - T-3014 / v2.11.7：关闭窗口行为（隐藏到托盘 / 直接退出）
 *
 * v2.7.10：从 src/routes/Settings.tsx 拆出，行为完全保留。
 */
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Sparkles, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Theme } from "@/stores/ui";

const ACCENT_PRESETS = [
  { name: "蓝紫", value: "#5B5BD6" },
  { name: "橙黄", value: "#F59E0B" },
  { name: "薄荷绿", value: "#10B981" },
  { name: "珊瑚红", value: "#F87171" },
];

/** v2.28.4：8 套主题的中文显示名映射
 * - light/dark/system：基础三套
 * - animal-island：动森风格（暖色 + 圆角 + 自定义光标 + 动森图标）
 * - morandi-sage/morandi-mist/warm-almond/soft-bean：v2.28.4 新增 4 套低饱和护眼亮色主题 */
const THEME_LABELS: Record<Theme, string> = {
  light: "浅色",
  dark: "深色",
  system: "跟随系统",
  "animal-island": "动森风格",
  "morandi-sage": "莫兰迪·灰绿",
  "morandi-mist": "莫兰迪·雾蓝",
  "warm-almond": "温暖杏仁黄",
  "soft-bean": "柔和豆沙绿",
};

interface Props {
  /** v2.28.0 T-3102：theme 类型扩展为包含 animal-island */
  theme: Theme;
  onThemeChange: (t: Theme) => void;
  accentColor: string;
  onAccentChange: (v: string) => void;
  /** T-3014 / v2.11.7：主窗口「关闭」按钮行为 */
  closeAction: "tray" | "exit";
  onCloseActionChange: (v: "tray" | "exit") => void;
}

export function AppearanceSection({
  theme,
  onThemeChange,
  accentColor,
  onAccentChange,
  closeAction,
  onCloseActionChange,
}: Props) {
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
        <CardDescription>调整 Vada 的视觉风格与窗口行为</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-xs">主题</Label>
          {/* v2.28.0 T-3102：新增「动森风格」第 4 主题选项
           * v2.28.4：新增 4 套莫兰迪/暖色主题（莫兰迪·灰绿 / 莫兰迪·雾蓝 / 温暖杏仁黄 / 柔和豆沙绿）
           * - grid-cols-2 两列布局，8 个按钮排成 4 行，按钮宽度足够显示 5 字中文
           * - 动森主题：暖色调 + 大圆角 + 自定义光标 + 动森图标
           * - 莫兰迪/暖色主题：低饱和护眼配色，仅覆盖 CSS 变量，用 lucide 图标 */}
          <div className="mt-2 grid grid-cols-2 gap-2">
            {([
              "light",
              "dark",
              "system",
              "animal-island",
              "morandi-sage",
              "morandi-mist",
              "warm-almond",
              "soft-bean",
            ] as const).map((t) => (
              <button
                key={t}
                onClick={() => onThemeChange(t)}
                data-testid={`theme-option-${t}`}
                className={cn(
                  "rounded-md border px-3 py-2 text-xs transition-colors",
                  theme === t
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card hover:bg-secondary"
                )}
              >
                {THEME_LABELS[t]}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            动森风格：暖色调 + 圆润字体 + 自定义光标 + 动森图标；莫兰迪/暖色：低饱和护眼配色
          </p>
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
        <Separator />
        {/* T-3014 / v2.11.7：关闭窗口行为 */}
        <div data-testid="close-action-section">
          <Label className="flex items-center gap-1.5 text-xs">
            <X className="h-3.5 w-3.5" />
            关闭窗口行为
          </Label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              onClick={() => onCloseActionChange("tray")}
              data-testid="close-action-tray"
              data-selected={closeAction === "tray"}
              className={cn(
                "rounded-md border px-3 py-2 text-left text-xs transition-colors",
                closeAction === "tray"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card hover:bg-secondary"
              )}
            >
              <div className="font-medium">隐藏到系统托盘</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                点击标题栏 × 后保留后台运行，从托盘恢复
              </div>
            </button>
            <button
              onClick={() => onCloseActionChange("exit")}
              data-testid="close-action-exit"
              data-selected={closeAction === "exit"}
              className={cn(
                "rounded-md border px-3 py-2 text-left text-xs transition-colors",
                closeAction === "exit"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card hover:bg-secondary"
              )}
            >
              <div className="font-medium">直接退出应用</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                点击标题栏 × 后立即结束进程
              </div>
            </button>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            变更立即生效；通过系统托盘右键「退出」始终可以强制结束应用
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
