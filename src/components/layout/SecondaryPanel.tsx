import { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useUIStore } from "@/stores/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SecondaryPanelProps {
  children?: ReactNode;
  className?: string;
}

export function SecondaryPanel({ children, className }: SecondaryPanelProps) {
  const { secondaryPanelOpen, toggleSecondaryPanel } = useUIStore();

  return (
    <>
      {secondaryPanelOpen && (
        <aside
          className={cn(
            "flex h-full w-[240px] flex-shrink-0 flex-col border-r border-border bg-card",
            className
          )}
        >
          {children}
        </aside>
      )}
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleSecondaryPanel}
        className="absolute left-[60px] top-1/2 z-10 h-6 w-6 -translate-y-1/2 rounded-full border border-border bg-card"
        style={{ marginLeft: secondaryPanelOpen ? "232px" : "0" }}
        title={secondaryPanelOpen ? "折叠二级面板" : "展开二级面板"}
      >
        {secondaryPanelOpen ? (
          <ChevronLeft className="h-3 w-3" />
        ) : (
          <ChevronRight className="h-3 w-3" />
        )}
      </Button>
    </>
  );
}
