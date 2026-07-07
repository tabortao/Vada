import { ReactNode } from "react";

interface TopBarProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
}

export function TopBar({ title, subtitle, right }: TopBarProps) {
  return (
    <header className="flex h-12 flex-shrink-0 items-center justify-between border-b border-border bg-card px-4">
      <div className="flex items-center gap-3">
        {title && <h1 className="text-sm font-semibold">{title}</h1>}
        {subtitle && (
          <span className="text-xs text-muted-foreground">{subtitle}</span>
        )}
      </div>
      <div className="flex items-center gap-2">{right}</div>
    </header>
  );
}
