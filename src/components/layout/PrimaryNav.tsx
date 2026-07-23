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
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "@/lib/cn";
import { call } from "@/lib/tauri";
import { useUIStore } from "@/stores/ui";
import { useSettings } from "@/hooks/useSettings";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

// T-3016 / v2.11.9：无用户头像时的 fallback logo
// - 源文件：src-tauri/icons/64x64.png（与系统托盘 / 应用安装包同源）
// - 与 v2.11.8 顶部 logo 复用同一份资源（现在仅作为头像 fallback）
const FALLBACK_AVATAR_URL = "/icons/vada-logo.png";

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
  // v2.8.0：读取用户头像路径（顶部头像渲染）
  const { data: settings } = useSettings();
  // v2.11.9：点击「设置」菜单项导航到 /settings
  const navigate = useNavigate();
  // v2.11.9：退出登录二次确认
  const confirm = useConfirm();

  const avatarSrc = settings?.avatar_path
    ? convertFileSrc(settings.avatar_path)
    : null;

  // v2.11.9：点击「退出登录」菜单项
  // - 先弹 confirm（防误操作）
  // - 确认后调 `app_exit` IPC → Rust 端 `AppHandle.exit(0)` 关闭整个 Vada 应用
  const handleSignOut = async () => {
    const ok = await confirm({
      title: "退出登录",
      description: "确认退出 Vada？应用将被关闭。",
      variant: "danger",
      confirmText: "退出登录",
    });
    if (!ok) return;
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
            <Settings className="mr-2 h-3.5 w-3.5" />
            设置
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            data-testid="nav-menu-signout"
            className="text-destructive focus:text-destructive"
            onSelect={handleSignOut}
          >
            <LogOut className="mr-2 h-3.5 w-3.5" />
            退出登录
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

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

      {/* T-3016 / v2.11.9：底部工具区（原「设置头像」已迁移到顶部菜单）
          - AI 助理 → 搜索（Ctrl+K） */}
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
          <Bot className="h-4 w-4" />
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
          <Search className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
