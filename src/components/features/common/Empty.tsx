import { ReactNode } from "react";

interface Props {
  title: string;
  desc?: string;
  cta?: ReactNode;
  icon?: ReactNode;
}

export function Empty({ title, desc, cta, icon }: Props) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {icon && <div className="mb-3 text-muted-foreground">{icon}</div>}
      <div className="text-sm font-medium">{title}</div>
      {desc && <div className="mt-1 text-xs text-muted-foreground">{desc}</div>}
      {cta && <div className="mt-4">{cta}</div>}
    </div>
  );
}
