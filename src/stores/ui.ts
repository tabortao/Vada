import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UIState {
  /** 主题：light | dark | system */
  theme: "light" | "dark" | "system";
  /** AI 助理侧栏是否展开 */
  aiPanelOpen: boolean;
  /** 二级面板是否展开 */
  secondaryPanelOpen: boolean;
  /** 全局搜索模态是否打开（Cmd+K） */
  globalSearchOpen: boolean;
  setTheme: (t: "light" | "dark" | "system") => void;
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

/** 应用主题 class 到 html 元素 */
export function applyThemeClass(theme: "light" | "dark" | "system") {
  const root = document.documentElement;
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", isDark);
}
