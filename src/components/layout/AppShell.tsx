import { useEffect, ReactNode } from "react";
import { PrimaryNav } from "./PrimaryNav";
import { SecondaryPanel } from "./SecondaryPanel";
import { AIAssistantPanel } from "./AIAssistantPanel";
import { WindowTitleBar } from "./WindowTitleBar";
import { GlobalSearch } from "@/components/features/search/GlobalSearch";
import { useUIStore } from "@/stores/ui";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { useProjectNoteList } from "@/hooks/useProjectNotes";
import { useProjectReviewList } from "@/hooks/useProjectReviews";
import { useReviewList } from "@/hooks/useReviews";
import { useReportList } from "@/hooks/useReports";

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
  // v2.8.0：全局搜索扩展到 7 类（项目 / 任务 / 附件 / 项目备注 / 项目复盘 / 日周月年复盘 / 报告）
  const { data: projectNotes = [] } = useProjectNoteList();
  const { data: projectReviews = [] } = useProjectReviewList();
  const { data: reviews = [] } = useReviewList({});
  const { data: reports = [] } = useReportList({});
  // v2.2.9：移除无过滤器的 useAttachmentList()。原来每页都全量加载附件，
  // 任何附件操作（上传/删除/重命名）都会触发 ["attachments"] 缓存失效，
  // 导致 AppShell 整树重渲染，界面持续闪动。改为 GlobalSearch 按需加载。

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
        projects={projects}
        tasks={tasks}
        projectNotes={projectNotes}
        projectReviews={projectReviews}
        reviews={reviews}
        reports={reports}
      />
    </div>
  );
}
