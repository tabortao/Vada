import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * 主题类型（v2.28.0 T-3102 扩展）
 * - light：浅色主题
 * - dark：深色主题（默认）
 * - system：跟随系统 prefers-color-scheme
 * - animal-island：动森风格主题（暖色调 + 大圆角 + 自定义光标 + 动森图标）
 *   设计参考：docs/Reference/ThinkFlow
 */
export type Theme = "light" | "dark" | "system" | "animal-island";

interface UIState {
  /** 主题：light | dark | system | animal-island */
  theme: Theme;
  /** AI 助理侧栏是否展开 */
  aiPanelOpen: boolean;
  /** 二级面板是否展开 */
  secondaryPanelOpen: boolean;
  /** 全局搜索模态是否打开（Cmd+K） */
  globalSearchOpen: boolean;
  setTheme: (t: Theme) => void;
  toggleAiPanel: () => void;
  toggleSecondaryPanel: () => void;
  setAiPanelOpen: (v: boolean) => void;
  openGlobalSearch: () => void;
  closeGlobalSearch: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: "dark",
      aiPanelOpen: true,
      secondaryPanelOpen: true,
      globalSearchOpen: false,
      setTheme: (theme) => {
        set({ theme });
        applyThemeClass(theme);
      },
      toggleAiPanel: () => set((s) => ({ aiPanelOpen: !s.aiPanelOpen })),
      toggleSecondaryPanel: () =>
        set((s) => ({ secondaryPanelOpen: !s.secondaryPanelOpen })),
      setAiPanelOpen: (v) => set({ aiPanelOpen: v }),
      openGlobalSearch: () => set({ globalSearchOpen: true }),
      closeGlobalSearch: () => set({ globalSearchOpen: false }),
    }),
    {
      name: "vada-ui-store",
    }
  )
);

/**
 * 应用主题 class 到 html 元素（v2.28.0 T-3102 扩展动森主题）
 *
 * - light / dark / system：只切换 .dark 类（亮/暗），移除 .theme-animal-island
 * - animal-island：移除 .dark 类，添加 .theme-animal-island 类
 *   动森主题是独立的亮色系主题，不与 .dark 叠加（避免暖色被深色覆盖）
 *
 * @param theme 当前主题值
 * @param matchMedia 可选，注入 matchMedia 便于测试（默认用 window.matchMedia）
 */
export function applyThemeClass(
  theme: Theme,
  matchMedia: (q: string) => { matches: boolean } = window.matchMedia
) {
  const root = document.documentElement;
  // 先统一移除动森主题类，避免残留
  root.classList.remove("theme-animal-island");

  if (theme === "animal-island") {
    // 动森主题：移除 .dark（独立亮色系），添加 .theme-animal-island
    root.classList.remove("dark");
    root.classList.add("theme-animal-island");
    return;
  }

  // light / dark / system：按原逻辑处理 .dark 类
  const isDark =
    theme === "dark" ||
    (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", isDark);
}
