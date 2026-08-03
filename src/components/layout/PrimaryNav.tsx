/**
 * 窄导航栏（v1.5.0 / T-3014~T-3016）
 *
 * - 60px 宽，垂直居中
 * - 颜色完全由 `sidebar` / `sidebar-foreground` / `sidebar-accent` / `sidebar-border` CSS 变量驱动
 *   亮 / 暗主题自动切换：亮主题 → 白底深字；暗主题 → 深底浅字
 * - 激活项使用 `bg-primary/15 text-primary`，两个主题下都保持蓝紫色高亮
 *
 * 布局演进：
 * - v1.5.0：底部布局（AI 助理图标 → 搜索图标（Ctrl+K）→ 用户头像（点击进入设置页））
 * - v2.8.0：用户头像改为读 `settings.avatar_path`，有则用 `convertFileSrc` 渲染真实图片，
 *   无则回退默认 User 图标（保持原 PrimaryNav 视觉一致）
 * - v2.11.8（T-3015）：Logo 从字符 "V" 改为真实图标（`public/icons/vada-logo.png`，
 *   源文件 `src-tauri/icons/64x64.png`）
 * - **v2.11.9（T-3016）导航栏 UI 重构**：
 *   - 顶部 logo → 用户头像（h-10 w-10 rounded-lg 方形圆角）
 *   - 头像 = Radix DropdownMenu 触发器
 *   - 菜单内容：「设置」（`Settings` 图标）+ 分隔线 +「退出登录」（`LogOut` 图标，红色）
 *   - 退出登录走 `useConfirm` 二次确认 + 调 `app_exit` IPC（关闭整个 Vada 应用）
 *   - 底部工具区删除原「设置头像」NavLink，只保留 AI 助理 + 搜索
 */
import { NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  CheckSquare,
  Folder,
  Calendar,
  Brain,
  FileText,
  Bot,
  Search,
  Settings,
  LogOut,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { IconName } from "animal-island-ui";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "@/lib/cn";
import { call } from "@/lib/tauri";
import { useUIStore } from "@/stores/ui";
import { useSettings } from "@/hooks/useSettings";
// T-3017 / v2.11.10：useConfirm 已移除（退出登录不再二次确认）
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
// v2.28.0 T-3102：动森主题图标包装组件
import { ThemedNavIcon } from "@/components/ui/ThemedNavIcon";

// T-3016 / v2.11.9：无用户头像时的 fallback logo
// - 源文件：src-tauri/icons/64x64.png（与系统托盘 / 应用安装包同源）
// - 与 v2.11.8 顶部 logo 复用同一份资源（现在仅作为头像 fallback）
const FALLBACK_AVATAR_URL = "/icons/vada-logo.png";

// v2.28.0 T-3102：主导航项 + 动森图标映射
// - animalIcon：动森主题下显示的彩色图标（icon-xxx 来自 animal-island-ui）
// - 未映射 animalIcon 的项在动森主题下仍显示原 lucide 图标
// 映射参考：docs/Reference/ThinkFlow/CLAUDE.md 的 Icon 用法表
const items: { to: string; icon: LucideIcon; label: string; animalIcon?: IconName }[] = [
  { to: "/", icon: LayoutDashboard, label: "工作台", animalIcon: "icon-map" },
  { to: "/tasks", icon: CheckSquare, label: "任务台", animalIcon: "icon-variant" },
  { to: "/projects", icon: Folder, label: "项目", animalIcon: "icon-design" },
  { to: "/calendar", icon: Calendar, label: "日历", animalIcon: "icon-critterpedia" },
  // v2.6.17：取消"资料库"页面入口（功能合并到项目文件夹 + 全局搜索）
  { to: "/review", icon: Brain, label: "复盘", animalIcon: "icon-camera" },
  { to: "/reports", icon: FileText, label: "报告", animalIcon: "icon-miles" },
];

export function PrimaryNav() {
  const { aiPanelOpen, toggleAiPanel, openGlobalSearch } = useUIStore();
  // v2.8.0：读取用户头像路径（顶部头像渲染）
  const { data: settings } = useSettings();
  // v2.11.9：点击「设置」菜单项导航到 /settings
  const navigate = useNavigate();
  // T-3017 / v2.11.10：useConfirm 已移除（退出登录直接退出，无二次确认）

  const avatarSrc = settings?.avatar_path
    ? convertFileSrc(settings.avatar_path)
    : null;

  // v2.11.9：点击「退出登录」菜单项
  // - T-3017 / v2.11.10：移除二次确认（用户偏好极简流程）
  // - 直接调 `app_exit` IPC → Rust 端 `AppHandle.exit(0)` 关闭整个 Vada 应用
  const handleSignOut = async () => {
    try {
      await call<void>("app_exit");
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("[PrimaryNav] app_exit 失败:", e);
    }
  };

  return (
    <aside
      data-testid="primary-nav"
      className="flex h-full w-[60px] flex-shrink-0 flex-col items-center border-r border-sidebar-border bg-sidebar py-3 text-sidebar-foreground"
    >
      {/* T-3016 / v2.11.9：顶部用户头像 + DropdownMenu 菜单
          - 方形圆角 h-10 w-10 rounded-lg
          - 有 avatar_path 时渲染真实头像，否则回退项目 logo */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            data-testid="nav-avatar-top"
            aria-label="用户菜单"
            title="账户"
            className="mb-4 flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-sidebar-border bg-card transition-colors hover:bg-sidebar-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="用户头像"
                data-testid="nav-avatar-img"
                className="h-full w-full object-cover"
              />
            ) : (
              <img
                src={FALLBACK_AVATAR_URL}
                alt="Vada"
                data-testid="nav-avatar-fallback"
                className="h-full w-full object-contain p-1"
              />
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="right"
          sideOffset={8}
          className="min-w-[160px]"
        >
          <DropdownMenuItem
            data-testid="nav-menu-settings"
            onSelect={() => navigate("/settings")}
          >
            {/* v2.28.4：设置图标用 icon-diy（避开主导航"项目"的 icon-design，用户菜单内不重复） */}
            <ThemedNavIcon LucideIcon={Settings} animalIconName="icon-diy" size={14} className="mr-2" />
            设置
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            data-testid="nav-menu-signout"
            className="text-destructive focus:text-destructive"
            onSelect={handleSignOut}
          >
            {/* v2.28.4：退出登录图标用 icon-shopping（避开主导航"搜索"的 icon-helicopter，用户菜单内不重复） */}
            <ThemedNavIcon LucideIcon={LogOut} animalIconName="icon-shopping" size={14} className="mr-2" />
            退出登录
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* 主导航图标 */}
      <nav className="flex flex-1 flex-col items-center gap-1">
        {items.map((it) => {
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
              <ThemedNavIcon
                LucideIcon={it.icon}
                animalIconName={it.animalIcon}
                size={20}
              />
            </NavLink>
          );
        })}
      </nav>

      {/* T-3016 / v2.11.9：底部工具区（原「设置头像」已迁移到顶部菜单）
          - AI 助理 → 搜索（Ctrl+K）
          - v2.28.0 T-3102：动森主题下用 icon-chat / icon-helicopter 替换 */}
      <div className="mt-2 flex w-full flex-col items-center gap-1">
        {/* AI 助理（点击切换右侧 AI 侧栏） */}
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
          <ThemedNavIcon LucideIcon={Bot} animalIconName="icon-chat" size={16} />
        </button>

        {/* 全局搜索（Ctrl+K） */}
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
          <ThemedNavIcon LucideIcon={Search} animalIconName="icon-helicopter" size={16} />
        </button>
      </div>
    </aside>
  );
}
