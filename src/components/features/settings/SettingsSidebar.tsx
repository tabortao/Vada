/**
 * 设置侧边栏导航（v2.7.10）
 *
 * 7 个分类：图标 + 文字 + active 高亮
 * 状态由父组件 useState 管理，无路由变化。
 *
 * 分类列表与图标：
 * 1. 数据与备份（Database）
 * 2. AI 配置（Sparkles）
 * 3. 任务状态（ListChecks）
 * 4. 专注计时（Timer）
 * 5. 快捷录入（Keyboard）
 * 6. 通知（Bell）
 * 7. 外观（Palette）
 */
import { Database, Sparkles, ListChecks, Timer, Keyboard, Bell, Palette } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/cn";

export type SettingsCategory =
  | "data-backup"
  | "ai"
  | "task-status"
  | "focus"
  | "hotkey"
  | "notification"
  | "appearance";

const CATEGORIES: Array<{
  value: SettingsCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "data-backup", label: "数据与备份", icon: Database },
  { value: "ai", label: "AI 配置", icon: Sparkles },
  { value: "task-status", label: "任务状态", icon: ListChecks },
  { value: "focus", label: "专注计时", icon: Timer },
  { value: "hotkey", label: "快捷录入", icon: Keyboard },
  { value: "notification", label: "通知", icon: Bell },
  { value: "appearance", label: "外观", icon: Palette },
];

interface Props {
  value: SettingsCategory;
  onChange: (next: SettingsCategory) => void;
}

export function SettingsSidebar({ value, onChange }: Props) {
  return (
    <aside
      className="flex w-[200px] flex-shrink-0 flex-col border-r border-border bg-card"
      data-testid="settings-sidebar"
    >
      <ScrollArea className="flex-1">
        <nav className="space-y-1 p-3">
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            const active = c.value === value;
            return (
              <button
                key={c.value}
                onClick={() => onChange(c.value)}
                data-testid={`settings-nav-${c.value}`}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-foreground/80 hover:bg-secondary"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4",
                    active ? "text-primary" : "text-muted-foreground"
                  )}
                />
                <span>{c.label}</span>
              </button>
            );
          })}
        </nav>
      </ScrollArea>
    </aside>
  );
}
