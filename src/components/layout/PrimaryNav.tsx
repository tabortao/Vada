import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  CheckSquare,
  Folder,
  Calendar,
  Library,
  Brain,
  FileText,
  Bot,
  User,
  Search,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useUIStore } from "@/stores/ui";

const items = [
  { to: "/", icon: LayoutDashboard, label: "工作台" },
  { to: "/tasks", icon: CheckSquare, label: "任务台" },
  { to: "/projects", icon: Folder, label: "项目" },
  { to: "/calendar", icon: Calendar, label: "日历" },
  { to: "/library", icon: Library, label: "资料库" },
  { to: "/review", icon: Brain, label: "复盘" },
  { to: "/reports", icon: FileText, label: "报告" },
];

/**
 * 窄导航栏（v1.5.0）
 *
 * - 60px 宽，垂直居中
 * - 颜色完全由 `sidebar` / `sidebar-foreground` / `sidebar-accent` / `sidebar-border` CSS 变量驱动
 *   亮 / 暗主题自动切换：亮主题 → 白底深字；暗主题 → 深底浅字
 * - 激活项使用 `bg-primary/15 text-primary`，两个主题下都保持蓝紫色高亮
 * - 底部布局（v1.5.0）：AI 助理图标 → 搜索图标（Ctrl+P）→ 用户头像（点击进入设置页）
 * - v1.5.0 调整：移除「设置」导航项；点击用户头像进入设置页；AI 助理按钮上移
 */
export function PrimaryNav() {
  const { aiPanelOpen, toggleAiPanel, openGlobalSearch } = useUIStore();

  return (
    <aside
      data-testid="primary-nav"
      className="flex h-full w-[60px] flex-shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar py-3 text-sidebar-foreground"
    >
      {/* Logo */}
      <div
        className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold"
        title="Vada"
      >
        V
      </div>

      {/* 主导航图标 */}
      <nav className="flex flex-1 flex-col items-center gap-1">
        {items.map((it) => {
          const Icon = it.icon;
          return (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.to === "/"}
              title={it.label}
              aria-label={it.label}
              data-testid={`nav-${it.to.slice(1) || "home"}`}
              className={({ isActive }) =>
                cn(
                  "flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors",
                  "hover:bg-sidebar-accent hover:text-sidebar-foreground",
                  isActive && "bg-primary/15 text-primary hover:bg-primary/20 hover:text-primary"
                )
              }
            >
              <Icon className="h-5 w-5" />
            </NavLink>
          );
        })}
      </nav>

      {/* 底部工具区：AI 助理 → 搜索 → 头像(进入设置) */}
      <div className="mt-2 flex w-full flex-col items-center gap-1">
        {/* AI 助理（点击切换右侧 AI 侧栏）—— 移至头像上方 */}
        <button
          onClick={toggleAiPanel}
          title="AI 助理"
          aria-label="AI 助理"
          aria-pressed={aiPanelOpen}
          data-testid="nav-ai"
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors",
            "hover:bg-sidebar-accent hover:text-sidebar-foreground",
            aiPanelOpen && "bg-sidebar-accent text-sidebar-foreground"
          )}
        >
          <Bot className="h-4 w-4" />
        </button>

        {/* 全局搜索（Ctrl+P） */}
        <button
          onClick={openGlobalSearch}
          title="搜索 (Ctrl+P)"
          aria-label="全局搜索"
          data-testid="nav-search"
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors",
            "hover:bg-sidebar-accent hover:text-sidebar-foreground",
          )}
        >
          <Search className="h-4 w-4" />
        </button>

        {/* 用户头像：点击进入设置页（v1.5.0 替代「设置」导航项） */}
        <NavLink
          to="/settings"
          title="个人设置"
          aria-label="个人设置"
          data-testid="nav-settings"
          className={({ isActive }) =>
            cn(
              "flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-primary transition-colors",
              "hover:bg-primary/30",
              isActive && "bg-primary/30 ring-2 ring-primary/40"
            )
          }
        >
          <User className="h-4 w-4" />
        </NavLink>
      </div>
    </aside>
  );
}
