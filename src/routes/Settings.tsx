/**
 * 设置页面（v2.7.10 侧边栏化重构）
 *
 * **布局**：flex 容器 → 左侧 200px 侧边栏（图标 + 文字 + active 高亮） + 右侧 ScrollArea 主内容区
 *
 * **状态**：useState<SettingsCategory>("data-backup")，无路由变化
 *
 * **7 个分类**（侧边栏导航）：
 * 1. 数据与备份（DataBackupSection）— 默认
 * 2. AI 配置（AISection）— v2.7.10 移除「AI 隐私模式」开关
 * 3. 任务状态（TaskStatusSection）
 * 4. 专注计时（FocusSection）
 * 5. 快捷录入（HotkeySection）— 含 hotkey 测试关注的所有 data-testid
 * 6. 通知（NotificationSection）
 * 7. 外观（AppearanceSection）
 *
 * **v2.7.10 变更**：
 * - 974 行 → ≤ 200 行（7 个 section 拆到 [src/components/features/settings/](file:///d:/Code/Rust/Vada/src/components/features/settings/)）
 * - 取消「报告占位符说明」卡片（PlaceholderSection 整个删除）
 * - 取消「AI 隐私模式」开关（AISection.onChange 简化为 2 参数；DB 字段保留）
 */
import { useState } from "react";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { useUIStore } from "@/stores/ui";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  SettingsSidebar,
  type SettingsCategory,
  DataBackupSection,
  AISection,
  TaskStatusSection,
  FocusSection,
  HotkeySection,
  NotificationSection,
  AppearanceSection,
} from "@/components/features/settings";

export function Settings() {
  const { data: settings, isLoading } = useSettings();
  const update = useUpdateSettings();
  const { theme, setTheme } = useUIStore();
  const [category, setCategory] = useState<SettingsCategory>("data-backup");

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
      <TopBar title="设置" subtitle="个性化 Vada 的行为与外观" />
      <div className="flex flex-1 overflow-hidden">
        {/* 左侧侧边栏 */}
        <SettingsSidebar value={category} onChange={setCategory} />
        {/* 右侧主内容区 */}
        <ScrollArea className="flex-1">
          <div
            className="mx-auto max-w-3xl space-y-4 p-6"
            data-testid="settings-content"
          >
            {category === "data-backup" && (
              <DataBackupSection
                dataDir={settings.data_dir ?? ""}
                backupDir={settings.backup_dir ?? null}
                onDataDirChange={(v) => patch({ data_dir: v })}
                onBackupDirChange={(v) => patch({ backup_dir: v })}
              />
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
              <HotkeySection
                hotkey={settings.quick_add_hotkey ?? "Alt+F"}
                onChange={(v) => patch({ quick_add_hotkey: v })}
              />
            )}
            {category === "notification" && (
              <NotificationSection
                enabled={settings.notification_enabled}
                onChange={(v) => patch({ notification_enabled: v })}
              />
            )}
            {category === "appearance" && (
              <AppearanceSection
                theme={theme}
                onThemeChange={setTheme}
                accentColor={settings.accent_color}
                onAccentChange={(v) => patch({ accent_color: v })}
              />
            )}
          </div>
        </ScrollArea>
      </div>
    </>
  );
}
