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
  Globe,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { IconName } from "animal-island-ui";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/cn";
// v2.28.0 T-3102：动森主题图标包装组件
import { ThemedNavIcon } from "@/components/ui/ThemedNavIcon";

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
  | "web"
  | "cli"
  | "ai-assistant"
  | "mcp"
  | "about";

// v2.28.0 T-3102：分类项 + 动森图标映射
// v2.28.3：补全快捷键 / 通知 / CLI 工具的动森图标映射（全部 14 项均有映射）
// v2.28.4：去重优化 — 动森只有 10 个图标，14 个分类无法全不重复
//   策略：用满 10 个图标，仅保留 4 组"语义相近"的合并重复（每组 2 项），达到 14-10=4 下限
//   - design      → 通用 + CLI 工具（工具/配置类）
//   - chat        → AI 配置 + AI 助理（AI 类）
//   - helicopter  → API 接入 + MCP 工具（集成/接口类）
//   - critterpedia→ 通知 + 关于（信息查看类）
//   其余 6 个图标（shopping/miles/variant/diy/map/camera）各独占一项，无重复
//   active 状态仍由背景色 + 文字色区分，不影响识别
const CATEGORIES: Array<{
  value: SettingsCategory;
  label: string;
  icon: LucideIcon;
  animalIcon?: IconName;
}> = [
  { value: "general", label: "通用", icon: SlidersHorizontal, animalIcon: "icon-design" },
  { value: "personal", label: "个人资料", icon: UserCircle, animalIcon: "icon-shopping" },
  { value: "data-backup", label: "数据与备份", icon: Database, animalIcon: "icon-miles" },
  { value: "ai", label: "AI 配置", icon: Sparkles, animalIcon: "icon-chat" },
  { value: "task-status", label: "任务状态", icon: ListChecks, animalIcon: "icon-variant" },
  { value: "focus", label: "专注计时", icon: Timer, animalIcon: "icon-diy" },
  { value: "hotkey", label: "快捷键", icon: Keyboard, animalIcon: "icon-map" },
  { value: "notification", label: "通知", icon: Bell, animalIcon: "icon-critterpedia" },
  { value: "appearance", label: "外观", icon: Palette, animalIcon: "icon-camera" },
  { value: "api", label: "API 接入", icon: Plug, animalIcon: "icon-helicopter" },
  // v2.35.1：Web 访问（手机 / 局域网 PWA）
  { value: "web", label: "Web 访问", icon: Globe, animalIcon: "icon-camera" },
  { value: "cli", label: "CLI 工具", icon: Terminal, animalIcon: "icon-design" },
  { value: "ai-assistant", label: "AI 助理", icon: Bot, animalIcon: "icon-chat" },
  // T-3033 / v2.13.0：MCP 端点（用 Cable 图标，区别于 Plug 表示"对接 / 协议层"）
  { value: "mcp", label: "MCP 工具", icon: Cable, animalIcon: "icon-helicopter" },
  // v2.25.0：关于页面（项目版本 + GitHub 地址）
  { value: "about", label: "关于", icon: Info, animalIcon: "icon-critterpedia" },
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
                <ThemedNavIcon
                  LucideIcon={c.icon}
                  animalIconName={c.animalIcon}
                  size={16}
                  className={cn(!active && "text-muted-foreground")}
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
