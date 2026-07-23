import { useEffect, ReactNode } from "react";
import { PrimaryNav } from "./PrimaryNav";
import { SecondaryPanel } from "./SecondaryPanel";
import { AIAssistantPanel } from "./AIAssistantPanel";
import { WindowTitleBar } from "./WindowTitleBar";
import { GlobalSearch } from "@/components/features/search/GlobalSearch";
import { useUIStore } from "@/stores/ui";

interface AppShellProps {
  /**
   * 二级面板内容（提供时渲染二级面板；不提供则完全不渲染，如工作台）
   */
  secondary?: ReactNode;
  /** AI 助理侧栏内容 */
  ai?: ReactNode;
  children: ReactNode;
}

export function AppShell({ secondary, ai, children }: AppShellProps) {
  const { secondaryPanelOpen, globalSearchOpen, openGlobalSearch, closeGlobalSearch } =
    useUIStore();
  // 仅当显式提供 secondary 内容时才渲染二级面板
  const showSecondary = secondary != null;

  // v2.2.9 + T-3025 / v2.11.12：移除全量数据预加载
  // - 之前 AppShell 在每个路由都加载 projects + tasks + projectNotes + projectReviews
  //   + reviews + reports 6 个全量数据查询，5s 轮询，每次 CRUD 触发 invalidate
  // - 现在 GlobalSearch 内部按需加载（仅在 open=true 时启用查询）
  // - 内存占用降低约 30-50%（数据规模相关），首屏 IPC 并发从 6 个降到 0 个
  // v2.8.0：Cmd/Ctrl+K 打开全局搜索（原 Ctrl+P）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isK = e.key === "k" || e.key === "K";
      if (isK && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        openGlobalSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openGlobalSearch]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <PrimaryNav />
      {showSecondary && (
        <SecondaryPanel isOpen={secondaryPanelOpen}>{secondary}</SecondaryPanel>
      )}
      <main className="relative flex flex-1 flex-col overflow-hidden">
        {/* T-3014 / v2.11.7 + T-3015 / v2.11.8：自绘窗口标题栏（min/max/close + 托盘，v2.11.8 移除 Logo + 标题） */}
        <WindowTitleBar />
        <div className="relative flex flex-1 flex-col overflow-hidden">
          {children}
        </div>
      </main>
      <AIAssistantPanel>{ai}</AIAssistantPanel>

      <GlobalSearch
        open={globalSearchOpen}
        onClose={closeGlobalSearch}
      />
    </div>
  );
}
