import { ReactNode } from "react";
import { PrimaryNav } from "./PrimaryNav";
import { SecondaryPanel } from "./SecondaryPanel";
import { AIAssistantPanel } from "./AIAssistantPanel";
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
  const { secondaryPanelOpen } = useUIStore();
  // 仅当显式提供 secondary 内容时才渲染二级面板
  const showSecondary = secondary != null;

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
    </div>
  );
}
