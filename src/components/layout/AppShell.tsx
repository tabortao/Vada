import { useEffect, ReactNode } from "react";
import { PrimaryNav } from "./PrimaryNav";
import { SecondaryPanel } from "./SecondaryPanel";
import { AIAssistantPanel } from "./AIAssistantPanel";
import { GlobalSearch } from "@/components/features/search/GlobalSearch";
import { useUIStore } from "@/stores/ui";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { useAttachmentList } from "@/hooks/useAttachments";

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

  // 加载全量数据供 GlobalSearch 检索（不命中数据库）
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const { data: attachments = [] } = useAttachmentList();

  // Cmd/Ctrl+P 打开全局搜索
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isP = e.key === "p" || e.key === "P";
      if (isP && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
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
        {children}
      </main>
      <AIAssistantPanel>{ai}</AIAssistantPanel>

      <GlobalSearch
        open={globalSearchOpen}
        onClose={closeGlobalSearch}
        projects={projects}
        tasks={tasks}
        attachments={attachments}
      />
    </div>
  );
}
