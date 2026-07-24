/**
 * 设置页面（v2.7.10 侧边栏化重构 + v2.8.0 默认页改为「个人资料」+ v2.9.0 新增「API 接入」
 *          + v2.10.1 新增「CLI 工具」+ v2.11.0 新增「AI 助理」+ v2.13.0 新增「MCP 工具」）
 *
 * **布局**：flex 容器 → 左侧 200px 侧边栏（图标 + 文字 + active 高亮） + 右侧 ScrollArea 主内容区
 *
 * **状态**：useState<SettingsCategory>("personal")，无路由变化
 *
 * **12 个分类**（侧边栏导航）：
 * 1. 个人资料（PersonalProfileSection）— v2.8.0 新增，默认
 * 2. 数据与备份（DataBackupSection）
 * 3. AI 配置（AISection）— v2.7.10 移除「AI 隐私模式」开关
 * 4. 任务状态（TaskStatusSection）
 * 5. 专注计时（FocusSection）
 * 6. 快捷录入（HotkeySection）— 含 hotkey 测试关注的所有 data-testid
 * 7. 通知（NotificationSection）
 * 8. 外观（AppearanceSection）
 * 9. API 接入（ApiSection）— v2.9.0 新增
 * 10. CLI 工具（CLISection）— v2.10.1 新增
 * 11. AI 助理（SoulSection）— v2.11.0 新增
 * 12. MCP 工具（McpSection）— v2.13.0 新增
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
  PersonalProfileSection,
  DataBackupSection,
  AISection,
  TaskStatusSection,
  FocusSection,
  HotkeySection,
  NotificationSection,
  AppearanceSection,
  ApiSection,
  CLISection,
  SoulSection,
  McpSection,
} from "@/components/features/settings";

/**
 * URL 参数 category 值 → SettingsCategory 映射
 *
 * v2.11.0 T-3006：让"AI 助理 → 前往配置"按钮直达 AI 设置页
 */
const CATEGORY_FROM_URL: Record<string, SettingsCategory> = {
  personal: "personal",
  "data-backup": "data-backup",
  ai: "ai",
  "task-status": "task-status",
  focus: "focus",
  hotkey: "hotkey",
  notification: "notification",
  appearance: "appearance",
  api: "api",
  cli: "cli",
  "ai-assistant": "ai-assistant",
  // T-3033 / v2.13.0：MCP 工具
  mcp: "mcp",
};

function parseCategoryParam(s: string | null): SettingsCategory {
  if (!s) return "personal";
  return CATEGORY_FROM_URL[s] ?? "personal";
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
            className="mx-auto max-w-3xl space-y-4 p-6"
            data-testid="settings-content"
          >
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
          </div>
        </ScrollArea>
      </div>
    </>
  );
}
