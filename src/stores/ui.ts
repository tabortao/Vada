import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * 主题类型（v2.28.0 T-3102 扩展 / v2.28.4 新增 4 套莫兰迪/暖色主题）
 * - light：浅色主题
 * - dark：深色主题（默认）
 * - system：跟随系统 prefers-color-scheme
 * - animal-island：动森风格主题（暖色调 + 大圆角 + 自定义光标 + 动森图标）
 *   设计参考：docs/Reference/ThinkFlow
 * - morandi-sage：莫兰迪·灰绿（低饱和灰绿，宁静）
 * - morandi-mist：莫兰迪·雾蓝（低饱和雾蓝，清爽）
 * - warm-almond：温暖杏仁黄（暖杏仁黄，温暖）
 * - soft-bean：柔和豆沙绿（柔和豆沙绿，温柔）
 *   v2.28.4 新增 4 套均为亮色系，仅覆盖 CSS 变量（无自定义光标/图标），与动森主题独立
 */
export type Theme =
  | "light"
  | "dark"
  | "system"
  | "animal-island"
  | "morandi-sage"
  | "morandi-mist"
  | "warm-almond"
  | "soft-bean";

/**
 * 自定义亮色主题 → html class 映射（v2.28.4 抽出，便于扩展）
 * - 这些主题都是亮色系（移除 .dark），通过各自 .theme-xxx 类覆盖 CSS 变量
 * - 新增主题只需在此表登记 + 在 globals.css 加对应 .theme-xxx 块
 */
const THEME_CLASS_MAP: Record<string, string> = {
  "animal-island": "theme-animal-island",
  "morandi-sage": "theme-morandi-sage",
  "morandi-mist": "theme-morandi-mist",
  "warm-almond": "theme-warm-almond",
  "soft-bean": "theme-soft-bean",
};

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
 * 应用主题 class 到 html 元素（v2.28.0 T-3102 / v2.28.4 扩展多套自定义主题）
 *
 * - light / dark / system：只切换 .dark 类（亮/暗），移除所有自定义主题类
 * - animal-island / morandi-sage / morandi-mist / warm-almond / soft-bean：
 *   移除 .dark 类 + 移除其他自定义主题类，添加对应 .theme-xxx 类
 *   这些主题都是独立的亮色系，不与 .dark 叠加（避免配色被深色覆盖）
 *
 * @param theme 当前主题值
 * @param matchMedia 可选，注入 matchMedia 便于测试（默认用 window.matchMedia）
 */
export function applyThemeClass(
  theme: Theme,
  matchMedia: (q: string) => { matches: boolean } = window.matchMedia
) {
  const root = document.documentElement;
  // 先统一移除所有自定义主题类，避免残留（v2.28.4：从单一 animal-island 扩展为遍历）
  Object.values(THEME_CLASS_MAP).forEach((cls) => root.classList.remove(cls));

  const customClass = THEME_CLASS_MAP[theme];
  if (customClass) {
    // 自定义亮色主题：移除 .dark（独立亮色系），添加对应主题类
    root.classList.remove("dark");
    root.classList.add(customClass);
    return;
  }

  // light / dark / system：按原逻辑处理 .dark 类
  const isDark =
    theme === "dark" ||
    (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", isDark);
}
