/**
 * Settings section 组件统一出口（v2.8.0 / v2.9.0 / v2.10.1 / v2.11.0 / v2.13.0 / v2.24.0 / v2.25.0）
 *
 * 入口：[src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 通过
 *       `@/components/features/settings` 导入所有 section 组件。
 *
 * 包含 14 个分类 + 1 个侧边栏：
 * 1. GeneralSection          - 通用（v2.24.0 新增：默认启动页 + 开机自启）
 * 2. PersonalProfileSection  - 个人资料（头像） v2.8.0 新增
 * 3. DataBackupSection       - 数据与备份（数据目录 + 备份与恢复占位）
 * 4. AISection               - AI 配置（供应商管理）
 * 5. TaskStatusSection       - 任务状态字典
 * 6. FocusSection            - 专注计时
 * 7. HotkeySection           - 快捷键（v2.24.0 改名 + 新增显示主窗口 Alt+V）
 * 8. NotificationSection     - 通知
 * 9. AppearanceSection       - 主题与外观
 * 10. ApiSection             - API 接入（v2.9.0 新增：RESTful API）
 * 11. CLISection             - CLI 工具（v2.10.1 新增：手动启用说明）
 * 12. SoulSection            - AI 助理（v2.11.0 新增：灵魂三件套 + 记忆）
 * 13. McpSection             - MCP 工具（v2.13.0 新增：Model Context Protocol）
 * 14. AboutSection           - 关于（v2.25.0 新增：项目版本 + GitHub 地址）
 * + SettingsSidebar         - 14 分类侧边栏导航
 */
export { SettingsSidebar, type SettingsCategory } from "./SettingsSidebar";
// v2.24.0：通用（默认启动页 + 开机自启）
export { GeneralSection } from "./GeneralSection";
export { PersonalProfileSection, AvatarPreview } from "./PersonalProfileSection";
export { DataBackupSection } from "./DataBackupSection";
export { AISection, type AiProviderRow } from "./AISection";
export { TaskStatusSection } from "./TaskStatusSection";
export { FocusSection } from "./FocusSection";
// v2.24.0：板块改名为「快捷键」，新增 show_window_hotkey 第二块
export { HotkeySection } from "./HotkeySection";
export { NotificationSection } from "./NotificationSection";
// v2.31.0 / T-3125：作息搭子（上下班时间 + 到点弹窗）
export { WorkHoursSection, type WorkHoursPatch } from "./WorkHoursSection";
// v2.32.0 / T-3126：喝水 / 站立提醒「云朵猫补水站」
export { WaterReminderSection, type WaterReminderPatch } from "./WaterReminderSection";
export { AppearanceSection } from "./AppearanceSection";
export { ApiSection } from "./ApiSection";
// v2.35.1：Web 访问（局域网开关 + 重置口令）
export { WebSection } from "./WebSection";
// v2.10.1：CLI 工具（手动启用说明；NSIS 取消自动改 PATH 后新增）
export { CLISection } from "./CLISection";
// v2.11.0：AI 助理（灵魂 + 记忆 + 技能 三合一面板）
export { SoulSection } from "./SoulSection";
// v2.11.0 T-3003：记忆面板（被 SoulSection 引用，也可独立使用）
export { MemoryPanel } from "./MemorySection";
// v2.11.0 T-3004：技能面板（被 SoulSection 引用，也可独立使用）
export { SkillPanel } from "./SkillSection";
// v2.13.0 / T-3033：MCP 端点（共享 RESTful API 端口 + Token，启用第三方 AI 工具调用）
export { McpSection } from "./McpSection";
// v2.25.0：关于页面（项目版本 + GitHub 仓库地址 + 关键特性）
export { AboutSection } from "./AboutSection";
