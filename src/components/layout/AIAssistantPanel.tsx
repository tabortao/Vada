import { ReactNode } from "react";
import { Bot, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useUIStore } from "@/stores/ui";

interface AIAssistantPanelProps {
  children?: ReactNode;
  className?: string;
}

export function AIAssistantPanel({ children, className }: AIAssistantPanelProps) {
  const { aiPanelOpen, setAiPanelOpen } = useUIStore();

  if (!aiPanelOpen) return null;

  return (
    <aside
      className={cn(
        "flex h-full w-[320px] flex-shrink-0 flex-col border-l border-border bg-card",
        className
      )}
    >
      <div className="flex h-12 flex-shrink-0 items-center justify-between border-b border-border px-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Bot className="h-4 w-4 text-primary" />
          AI 助理
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={() => setAiPanelOpen(false)}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-hidden">{children}</div>
    </aside>
  );
}
