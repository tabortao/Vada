/**
 * 设置侧边栏导航（v2.8.0：新增「个人资料」分类 / v2.9.0：新增「API 接入」分类
 *                    / v2.11.0：新增「AI 助理」分类 / v2.10.1：新增「CLI 工具」分类
 *                    / v2.13.0：新增「MCP 工具」分类
 *                    / v2.24.0：新增「通用」分类 + 「快捷录入」→「快捷键」改名
 *                    / v2.25.0：新增「关于」分类）
 *
 * 14 个分类：图标 + 文字 + active 高亮
 * 状态由父组件 useState 管理，无路由变化。
 *
 * 分类列表与图标：
 * 1. 通用（SlidersHorizontal）       v2.24.0 新增（默认启动页 + 开机自启）
 * 2. 个人资料（UserCircle）       v2.8.0 新增
 * 3. 数据与备份（Database）
 * 4. AI 配置（Sparkles）
 * 5. 任务状态（ListChecks）
 * 6. 专注计时（Timer）
 * 7. 快捷键（Keyboard）              v2.24.0 改名（原「快捷录入」，新增「显示主窗口」快捷键）
 * 8. 通知（Bell）
 * 9. 外观（Palette）
 * 10. API 接入（Plug）            v2.9.0 新增
 * 11. CLI 工具（Terminal）        v2.10.1 新增（手动启用说明）
 * 12. AI 助理（Bot）             v2.11.0 新增
 * 13. MCP 工具（Cable）           v2.13.0 新增（Model Context Protocol）
 * 14. 关于（Info）                v2.25.0 新增（项目版本 + GitHub 地址）
 */
import {
  UserCircle,
  Database,
  Sparkles,
  ListChecks,
  Timer,
  Keyboard,
  Bell,
  Palette,
  Plug,
  Terminal,
  Bot,
  Cable,
  SlidersHorizontal,
  Info,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/cn";

export type SettingsCategory =
  | "general"
  | "personal"
  | "data-backup"
  | "ai"
  | "task-status"
  | "focus"
  | "hotkey"
  | "notification"
  | "appearance"
  | "api"
  | "cli"
  | "ai-assistant"
  | "mcp"
  | "about";

const CATEGORIES: Array<{
  value: SettingsCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "general", label: "通用", icon: SlidersHorizontal },
  { value: "personal", label: "个人资料", icon: UserCircle },
  { value: "data-backup", label: "数据与备份", icon: Database },
  { value: "ai", label: "AI 配置", icon: Sparkles },
  { value: "task-status", label: "任务状态", icon: ListChecks },
  { value: "focus", label: "专注计时", icon: Timer },
  { value: "hotkey", label: "快捷键", icon: Keyboard },
  { value: "notification", label: "通知", icon: Bell },
  { value: "appearance", label: "外观", icon: Palette },
  { value: "api", label: "API 接入", icon: Plug },
  { value: "cli", label: "CLI 工具", icon: Terminal },
  { value: "ai-assistant", label: "AI 助理", icon: Bot },
  // T-3033 / v2.13.0：MCP 端点（用 Cable 图标，区别于 Plug 表示"对接 / 协议层"）
  { value: "mcp", label: "MCP 工具", icon: Cable },
  // v2.25.0：关于页面（项目版本 + GitHub 地址）
  { value: "about", label: "关于", icon: Info },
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
