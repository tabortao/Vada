/**
 * 设置页面（v2.7.10 侧边栏化重构 + v2.8.0 默认页改为「个人资料」+ v2.9.0 新增「API 接入」
 *          + v2.10.1 新增「CLI 工具」+ v2.11.0 新增「AI 助理」+ v2.13.0 新增「MCP 工具」
 *          + v2.24.0 新增「通用」+ 「快捷录入」→「快捷键」+ 新增 show_window_hotkey）
 *
 * **布局**：flex 容器 → 左侧 200px 侧边栏（图标 + 文字 + active 高亮） + 右侧 ScrollArea 主内容区
 *
 * **状态**：useState<SettingsCategory>("general")（v2.24.0 默认改为「通用」），无路由变化
 *
 * **13 个分类**（侧边栏导航）：
 * 1. 通用（GeneralSection）— v2.24.0 新增（默认启动页 + 开机自启）
 *    v2.32.2：新增「日历隐藏周末」开关（月视图 / 周视图）
 * 2. 个人资料（PersonalProfileSection）— v2.8.0 新增
 * 3. 数据与备份（DataBackupSection）
 * 4. AI 配置（AISection）— v2.7.10 移除「AI 隐私模式」开关
 * 5. 任务状态（TaskStatusSection）
 * 6. 专注计时（FocusSection）
 * 7. 快捷键（HotkeySection）— v2.24.0 改名（原「快捷录入」），新增 show_window_hotkey
 * 8. 通知（NotificationSection）
 * 9. 外观（AppearanceSection）
 * 10. API 接入（ApiSection）— v2.9.0 新增
 * 11. CLI 工具（CLISection）— v2.10.1 新增
 * 12. AI 助理（SoulSection）— v2.11.0 新增
 * 13. MCP 工具（McpSection）— v2.13.0 新增
 *
 * **v2.7.10 变更**：
 * - 974 行 → ≤ 200 行（7 个 section 拆到 [src/components/features/settings/](file:///d:/Code/Rust/Vada/src/components/features/settings/)）
 * - 取消「报告占位符说明」卡片（PlaceholderSection 整个删除）
 * - 取消「AI 隐私模式」开关（AISection.onChange 简化为 2 参数；DB 字段保留）
 *
 * **v2.8.0 变更**：
 * - 新增 PersonalProfileSection 分类（用户头像管理）
 * - 默认页从「数据与备份」改为「个人资料」（用户进设置第一眼看到自己的头像）
 *
 * **v2.9.0 变更**：
 * - 新增 ApiSection 分类（RESTful API 总开关 + Token 管理）
 *
 * **v2.13.0 变更**：
 * - 新增 McpSection 分类（共享 RESTful API 端口 + Token，启用第三方 AI 工具调用）
 *
 * **v2.24.0 变更**：
 * - 新增 GeneralSection 分类（默认启动页 + 开机自启）
 * - HotkeySection 拆分两块（快捷录入 Alt+F + 显示主窗口 Alt+V）
 * - 默认页从「个人资料」改为「通用」
 */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { useUIStore } from "@/stores/ui";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  SettingsSidebar,
  type SettingsCategory,
  GeneralSection,
  PersonalProfileSection,
  DataBackupSection,
  AISection,
  TaskStatusSection,
  FocusSection,
  HotkeySection,
  NotificationSection,
  // v2.31.0：作息搭子（上下班时间 + 到点弹窗）
  WorkHoursSection,
  // v2.32.0 / T-3126：喝水 / 站立提醒
  WaterReminderSection,
  AppearanceSection,
  ApiSection,
  // v2.35.1：Web 访问（局域网开关 + 重置口令）
  WebSection,
  CLISection,
  SoulSection,
  McpSection,
  // v2.25.0：关于页面（项目版本 + GitHub 地址 + 关键特性）
  AboutSection,
} from "@/components/features/settings";
// v2.30.7：任务台默认视图（设置 → 通用）
import { DEFAULT_TASK_VIEW, isViewMode } from "@/types/taskView";

/**
 * URL 参数 category 值 → SettingsCategory 映射
 *
 * v2.11.0 T-3006：让"AI 助理 → 前往配置"按钮直达 AI 设置页
 * v2.24.0：加 general 映射
 */
const CATEGORY_FROM_URL: Record<string, SettingsCategory> = {
  general: "general",
  personal: "personal",
  "data-backup": "data-backup",
  ai: "ai",
  "task-status": "task-status",
  focus: "focus",
  hotkey: "hotkey",
  notification: "notification",
  appearance: "appearance",
  api: "api",
  web: "web",
  cli: "cli",
  "ai-assistant": "ai-assistant",
  // T-3033 / v2.13.0：MCP 工具
  mcp: "mcp",
  // v2.25.0：关于页面
  about: "about",
};

function parseCategoryParam(s: string | null): SettingsCategory {
  if (!s) return "general";
  return CATEGORY_FROM_URL[s] ?? "general";
}

export function Settings() {
  const { data: settings, isLoading } = useSettings();
  const update = useUpdateSettings();
  const { theme, setTheme } = useUIStore();
  // v2.11.0 T-3006：URL 参数 ?category=ai 可预选 AI 配置页
  const [searchParams, setSearchParams] = useSearchParams();
  const [category, setCategoryState] = useState<SettingsCategory>(
    parseCategoryParam(searchParams.get("category")),
  );

  function setCategory(next: SettingsCategory) {
    setCategoryState(next);
    // 同步到 URL（保持可分享 / 可前进后退）
    setSearchParams({ category: next }, { replace: true });
  }

  if (isLoading || !settings) {
    return (
      <>
        <TopBar title="设置" />
        <div className="flex-1 p-6 text-sm text-muted-foreground">加载设置…</div>
      </>
    );
  }

  async function patch(partial: Partial<typeof settings>) {
    if (!settings) return;
    await update.mutateAsync({ ...settings, ...partial });
  }

  return (
    <>
      <TopBar title="设置" />
      <div className="flex flex-1 overflow-hidden">
        {/* 左侧侧边栏 */}
        <SettingsSidebar value={category} onChange={setCategory} />
        {/* 右侧主内容区 */}
        <ScrollArea className="flex-1">
          <div
            className="mx-auto max-w-6xl space-y-4 p-6"
            data-testid="settings-content"
          >
            {category === "general" && (
              // v2.24.0：通用（默认启动页 + 开机自启）
              <GeneralSection
                defaultRoute={settings.default_route ?? "/"}
                onDefaultRouteChange={(v) => patch({ default_route: v })}
                taskDefaultView={isViewMode(settings.task_default_view) ? settings.task_default_view : DEFAULT_TASK_VIEW}
                onTaskDefaultViewChange={(v) => patch({ task_default_view: v })}
                // v2.32.2：日历月视图 / 周视图是否隐藏周末
                hideWeekends={settings.calendar_hide_weekends ?? false}
                onHideWeekendsChange={(v) => patch({ calendar_hide_weekends: v })}
                autostartEnabled={settings.autostart_enabled ?? false}
                onAutostartChange={(v) => patch({ autostart_enabled: v })}
              />
            )}
            {category === "personal" && <PersonalProfileSection />}
            {category === "data-backup" && (
              // T-3030 / v2.12.0：3 Card 布局（数据目录 / 备份 / 恢复）
              // 移除 backupDir / onBackupDirChange / onDataDirChange props
              // 新流程：DataBackupSection 内部用 useConfirm + 三个 IPC 命令
              <DataBackupSection dataDir={settings.data_dir ?? ""} />
            )}
            {category === "ai" && (
              <AISection
                providers={settings.ai_providers}
                activeAi={settings.active_ai}
                /**
                 * v2.7.10：去掉 ai_privacy_mode 字段（UI 已移除）。
                 * 数据库字段保留，patch() 不再写此字段。
                 */
                onChange={(providers, activeAi) =>
                  patch({ ai_providers: providers, active_ai: activeAi })
                }
              />
            )}
            {category === "task-status" && <TaskStatusSection />}
            {category === "focus" && (
              <FocusSection
                pomodoroMinutes={settings.pomodoro_default_minutes}
                onChange={(v) => patch({ pomodoro_default_minutes: v })}
              />
            )}
            {category === "hotkey" && (
              // v2.24.0：快捷键板块改名 + 新增 show_window_hotkey 块
              <HotkeySection
                quickAddHotkey={settings.quick_add_hotkey ?? "Alt+F"}
                onQuickAddChange={(v) => patch({ quick_add_hotkey: v })}
                showWindowHotkey={settings.show_window_hotkey ?? "Alt+V"}
                onShowWindowChange={(v) => patch({ show_window_hotkey: v })}
              />
            )}
            {category === "notification" && (
              <div className="space-y-4">
                <NotificationSection
                  enabled={settings.notification_enabled}
                  onChange={(v) => patch({ notification_enabled: v })}
                />
                {/* v2.31.0 / T-3125：作息搭子（上下班时间 + 到点弹窗） */}
                <WorkHoursSection
                  enabled={settings.work_reminder_enabled ?? false}
                  startTime={settings.work_start_time ?? "09:00"}
                  lunchTime={settings.work_lunch_time ?? "11:30"}
                  afternoonTime={settings.work_afternoon_time ?? "14:05"}
                  endTime={settings.work_end_time ?? "18:00"}
                  autoCloseSeconds={settings.work_reminder_auto_close_seconds ?? 5}
                  onChange={(v) => patch(v)}
                />
                {/* v2.32.0 / T-3126：云朵猫补水站（喝水 + 站立提醒） */}
                <WaterReminderSection
                  enabled={settings.water_reminder_enabled ?? false}
                  startTime={settings.water_start_time ?? "09:00"}
                  endTime={settings.water_end_time ?? "18:00"}
                  lunchStart={settings.water_lunch_start ?? "13:00"}
                  lunchEnd={settings.water_lunch_end ?? "14:00"}
                  intervalMinutes={settings.water_interval_minutes ?? 30}
                  cupMl={settings.water_cup_ml ?? 250}
                  drinkCloseSeconds={settings.water_reminder_auto_close_seconds ?? 10}
                  standCloseSeconds={settings.water_stand_auto_close_seconds ?? 10}
                  standEnabled={settings.water_stand_reminder_enabled ?? true}
                  standDelayMinutes={settings.water_stand_delay_minutes ?? 20}
                  onChange={(v) => patch(v)}
                />
              </div>
            )}
            {category === "appearance" && (
                <AppearanceSection
                  theme={theme}
                  onThemeChange={setTheme}
                  accentColor={settings.accent_color}
                  onAccentChange={(v) => patch({ accent_color: v })}
                  // T-3014 / v2.11.7：关闭窗口行为
                  closeAction={settings.close_action}
                  onCloseActionChange={(v) => patch({ close_action: v })}
                />
              )}
            {category === "api" && (
              <ApiSection
                api={settings.api}
                onChange={(api) => patch({ api })}
              />
            )}
            {/* v2.35.1：Web 访问（局域网开关 + 管理口令重置） */}
            {category === "web" && <WebSection />}
            {category === "cli" && <CLISection />}
            {/* v2.11.3 T-3010：补上 AI 助理分类渲染（之前侧边栏有但路由未挂载 → 点击空白） */}
            {category === "ai-assistant" && <SoulSection />}
            {/* T-3033 / v2.13.0：MCP 工具（共享 RESTful API 端口 + Token） */}
            {category === "mcp" && (
              <McpSection
                api={settings.api}
                mcp={settings.mcp}
                onChange={(mcp) => patch({ mcp })}
                // v2.13.1 / T-3033-fix：用户开启 MCP 时自动开启 API
                // （MCP 与 RESTful 共用 1421 端口，API 未启用则 MCP 不可用）
                onApiChange={(api) => patch({ api })}
              />
            )}
            {/* v2.25.0：关于页面（项目版本 + GitHub 地址 + 关键特性） */}
            {category === "about" && <AboutSection />}
          </div>
        </ScrollArea>
      </div>
    </>
  );
}
