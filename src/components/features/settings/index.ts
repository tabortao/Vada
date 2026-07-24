/**
 * Settings section 组件统一出口（v2.8.0 / v2.9.0 / v2.10.1 / v2.11.0 / v2.13.0）
 *
 * 入口：[src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 通过
 *       `@/components/features/settings` 导入所有 section 组件。
 *
 * 包含 12 个分类 + 1 个侧边栏 + 1 个 AISection 类型：
 * 1. PersonalProfileSection - 个人资料（头像） v2.8.0 新增
 * 2. DataBackupSection     - 数据与备份（数据目录 + 备份与恢复占位）
 * 3. AISection             - AI 配置（供应商管理）
 * 4. TaskStatusSection     - 任务状态字典
 * 5. FocusSection          - 专注计时
 * 6. HotkeySection         - 快捷录入全局快捷键
 * 7. NotificationSection   - 通知
 * 8. AppearanceSection     - 主题与外观
 * 9. ApiSection            - API 接入（v2.9.0 新增：RESTful API）
 * 10. CLISection           - CLI 工具（v2.10.1 新增：手动启用说明）
 * 11. SoulSection          - AI 助理（v2.11.0 新增：灵魂三件套 + 记忆）
 * 12. McpSection           - MCP 工具（v2.13.0 新增：Model Context Protocol）
 * + SettingsSidebar        - 12 分类侧边栏导航
 */
export { SettingsSidebar, type SettingsCategory } from "./SettingsSidebar";
export { PersonalProfileSection, AvatarPreview } from "./PersonalProfileSection";
export { DataBackupSection } from "./DataBackupSection";
export { AISection, type AiProviderRow } from "./AISection";
export { TaskStatusSection } from "./TaskStatusSection";
export { FocusSection } from "./FocusSection";
export { HotkeySection } from "./HotkeySection";
export { NotificationSection } from "./NotificationSection";
export { AppearanceSection } from "./AppearanceSection";
export { ApiSection } from "./ApiSection";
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
