/**
 * Settings section 组件统一出口（v2.7.10）
 *
 * 入口：[src/routes/Settings.tsx](file:///d:/Code/Rust/Vada/src/routes/Settings.tsx) 通过
 *       `@/components/features/settings` 导入所有 section 组件。
 *
 * 包含 7 个分类 + 1 个侧边栏 + 1 个 AISection 类型：
 * 1. DataBackupSection  - 数据与备份（数据目录 + 备份与恢复占位）
 * 2. AISection          - AI 配置（已移除 AI 隐私模式）
 * 3. TaskStatusSection  - 任务状态字典
 * 4. FocusSection       - 专注计时
 * 5. HotkeySection      - 快捷录入全局快捷键
 * 6. NotificationSection - 通知
 * 7. AppearanceSection  - 主题与外观
 * + SettingsSidebar     - 7 分类侧边栏导航
 */
export { SettingsSidebar, type SettingsCategory } from "./SettingsSidebar";
export { DataBackupSection } from "./DataBackupSection";
export { AISection, type AiProviderRow } from "./AISection";
export { TaskStatusSection } from "./TaskStatusSection";
export { FocusSection } from "./FocusSection";
export { HotkeySection } from "./HotkeySection";
export { NotificationSection } from "./NotificationSection";
export { AppearanceSection } from "./AppearanceSection";
