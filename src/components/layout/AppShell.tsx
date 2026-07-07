import { ReactNode } from "react";
import { PrimaryNav } from "./PrimaryNav";
import { SecondaryPanel } from "./SecondaryPanel";
import { AIAssistantPanel } from "./AIAssistantPanel";
import { useUIStore } from "@/stores/ui";

interface AppShellProps {
  secondary?: ReactNode;
  ai?: ReactNode;
  children: ReactNode;
}

export function AppShell({ secondary, ai, children }: AppShellProps) {
  const { secondaryPanelOpen } = useUIStore();

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <PrimaryNav />
      {secondaryPanelOpen && <SecondaryPanel>{secondary}</SecondaryPanel>}
      {!secondaryPanelOpen && <SecondaryPanel />}
      <main className="relative flex flex-1 flex-col overflow-hidden">
        {children}
      </main>
      <AIAssistantPanel>{ai}</AIAssistantPanel>
    </div>
  );
}
