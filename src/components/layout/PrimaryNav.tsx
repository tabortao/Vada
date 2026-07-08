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
  Settings,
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
  { to: "/ai", icon: Bot, label: "AI 助理" },
  { to: "/settings", icon: Settings, label: "设置" },
];

/**
 * 窄导航栏
 *
 * - 60px 宽，垂直居中
 * - 颜色完全由 `sidebar` / `sidebar-foreground` / `sidebar-accent` / `sidebar-border` CSS 变量驱动
 *   亮 / 暗主题自动切换：亮主题 → 白底深字；暗主题 → 深底浅字
 * - 激活项使用 `bg-primary/15 text-primary`，两个主题下都保持蓝紫色高亮
 * - 底部「搜索」按钮（Search 图标）触发全局搜索（Cmd/Ctrl+K）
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

      {/* 导航图标 */}
      <nav className="flex flex-1 flex-col items-center gap-1">
        {items.map((it) => {
          const Icon = it.icon;
          // AI 助理：点击切换侧栏
          if (it.to === "/ai") {
            return (
              <button
                key={it.to}
                onClick={toggleAiPanel}
                title={it.label}
                aria-label={it.label}
                aria-pressed={aiPanelOpen}
                data-testid={`nav-${it.to.slice(1)}`}
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors",
                  "hover:bg-sidebar-accent hover:text-sidebar-foreground",
                  aiPanelOpen && "bg-sidebar-accent text-sidebar-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
              </button>
            );
          }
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

      {/* 头像 */}
      <div className="mt-2 flex w-full flex-col items-center gap-1">
        <button
          onClick={openGlobalSearch}
          title="搜索 (Ctrl+K)"
          aria-label="全局搜索"
          data-testid="nav-search"
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors",
            "hover:bg-sidebar-accent hover:text-sidebar-foreground",
          )}
        >
          <Search className="h-4 w-4" />
        </button>
        <div
          className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-primary"
          title="个人"
        >
          <User className="h-4 w-4" />
        </div>
      </div>
    </aside>
  );
}
