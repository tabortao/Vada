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

export function PrimaryNav() {
  const { aiPanelOpen, toggleAiPanel } = useUIStore();

  return (
    <aside className="flex h-full w-[60px] flex-shrink-0 flex-col items-center bg-sidebar py-3 text-sidebar-foreground">
      {/* Logo */}
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold">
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
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
                  aiPanelOpen && "bg-secondary text-foreground"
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
              className={({ isActive }) =>
                cn(
                  "flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
                  isActive && "bg-primary/20 text-primary"
                )
              }
            >
              <Icon className="h-5 w-5" />
            </NavLink>
          );
        })}
      </nav>

      {/* 头像 */}
      <div className="mt-2 flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-primary">
        <User className="h-4 w-4" />
      </div>
    </aside>
  );
}
