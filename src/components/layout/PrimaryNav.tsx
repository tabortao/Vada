/**
 * 窄导航栏（v1.5.0）
 *
 * - 60px 宽，垂直居中
 * - 颜色完全由 `sidebar` / `sidebar-foreground` / `sidebar-accent` / `sidebar-border` CSS 变量驱动
 *   亮 / 暗主题自动切换：亮主题 → 白底深字；暗主题 → 深底浅字
 * - 激活项使用 `bg-primary/15 text-primary`，两个主题下都保持蓝紫色高亮
 * - 底部布局（v1.5.0）：AI 助理图标 → 搜索图标（Ctrl+K）→ 用户头像（点击进入设置页）
 * - v1.5.0 调整：移除「设置」导航项；点击用户头像进入设置页；AI 助理按钮上移
 * - v2.8.0：用户头像改为读 `settings.avatar_path`，有则用 `convertFileSrc` 渲染真实图片，
 *   无则回退默认 User 图标（保持原 PrimaryNav 视觉一致）
 * - T-3015 / v2.11.8：Logo 从字符 "V" 改为真实图标（`public/icons/vada-logo.png`，
 *   源文件 `src-tauri/icons/64x64.png`），视觉与系统托盘 / 安装包图标一致
 */
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  CheckSquare,
  Folder,
  Calendar,
  Brain,
  FileText,
  Bot,
  User,
  Search,
} from "lucide-react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "@/lib/cn";
import { useUIStore } from "@/stores/ui";
import { useSettings } from "@/hooks/useSettings";

// T-3015 / v2.11.8：导航栏 Logo
// - 源文件：src-tauri/icons/64x64.png（与系统托盘 / 应用安装包同源）
// - 复制到 public/ 是因为 Vite + Tauri 静态资源最简方案：
//   1) Vite 直接复制 public/ 到 dist 根目录
//   2) 运行时可直接用 `/icons/vada-logo.png` 访问（无需 convertFileSrc 异步）
//   3) 升级图标只需重新执行 `Copy-Item src-tauri/icons/64x64.png public/icons/vada-logo.png`
const VADA_LOGO_URL = "/icons/vada-logo.png";

const items = [
  { to: "/", icon: LayoutDashboard, label: "工作台" },
  { to: "/tasks", icon: CheckSquare, label: "任务台" },
  { to: "/projects", icon: Folder, label: "项目" },
  { to: "/calendar", icon: Calendar, label: "日历" },
  // v2.6.17：取消"资料库"页面入口（功能合并到项目文件夹 + 全局搜索）
  { to: "/review", icon: Brain, label: "复盘" },
  { to: "/reports", icon: FileText, label: "报告" },
];

export function PrimaryNav() {
  const { aiPanelOpen, toggleAiPanel, openGlobalSearch } = useUIStore();
  // v2.8.0：读取用户头像路径（用于左下角真实头像展示）
  const { data: settings } = useSettings();
  const avatarSrc = settings?.avatar_path
    ? convertFileSrc(settings.avatar_path)
    : null;

  return (
    <aside
      data-testid="primary-nav"
      className="flex h-full w-[60px] flex-shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar py-3 text-sidebar-foreground"
    >
      {/* T-3015 / v2.11.8：Logo 改为真实图标（源 src-tauri/icons/64x64.png） */}
      <div
        className="mb-4 flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg"
        title="Vada"
      >
        <img
          src={VADA_LOGO_URL}
          alt="Vada"
          data-testid="primary-nav-logo"
          className="h-full w-full object-contain"
        />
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

        {/* 全局搜索（Ctrl+K）—— v2.8.0：快捷键提示改为 Ctrl+K */}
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

        {/* 用户头像：点击进入设置页（v1.5.0 替代「设置」导航项） */}
        {/* v2.8.0：有 avatar_path 时用 <img> 显示真实头像，否则回退 User 图标 */}
        <NavLink
          to="/settings"
          title="个人设置"
          aria-label="个人设置"
          data-testid="nav-settings"
          data-has-avatar={avatarSrc ? "true" : "false"}
          className={({ isActive }) =>
            cn(
              "flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-primary/20 text-primary transition-colors",
              "hover:bg-primary/30",
              isActive && "bg-primary/30 ring-2 ring-primary/40"
            )
          }
        >
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt="用户头像"
              className="h-full w-full object-cover"
              data-testid="nav-avatar-img"
            />
          ) : (
            <User className="h-4 w-4" data-testid="nav-avatar-default" />
          )}
        </NavLink>
      </div>
    </aside>
  );
}
