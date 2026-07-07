import { useState } from "react";
import { useProjects } from "@/hooks/useProjects";
import { useProjectsUIStore } from "@/stores/feature";
import { Plus, Folder, Archive, Tag as TagIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link, useNavigate, useParams } from "react-router-dom";

export function ProjectsSecondaryPanel() {
  const { data: projects = [] } = useProjects(false);
  const { data: archived = [] } = useProjects(true);
  const selectedId = useProjectsUIStore((s) => s.selectedId);
  const setSelectedId = useProjectsUIStore((s) => s.setSelectedId);
  const navigate = useNavigate();
  const { id } = useParams();

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          项目
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={() => navigate("/projects")}
          title="新建项目"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        <SectionTitle>进行中</SectionTitle>
        {projects.length === 0 ? (
          <div className="px-2 py-3 text-xs text-muted-foreground">暂无项目</div>
        ) : (
          projects.map((p) => (
            <ProjectItem
              key={p.id}
              id={p.id}
              name={p.name}
              type={p.type}
              active={id === p.id || selectedId === p.id}
              onClick={() => {
                setSelectedId(p.id);
                navigate(`/projects/${p.id}`);
              }}
            />
          ))
        )}

        {archived.length > projects.length && (
          <>
            <SectionTitle className="mt-4">
              <Archive className="mr-1 h-3 w-3" /> 已归档
            </SectionTitle>
            {archived
              .filter((p) => p.status === "archived")
              .map((p) => (
                <ProjectItem
                  key={p.id}
                  id={p.id}
                  name={p.name}
                  type={p.type}
                  active={id === p.id}
                  onClick={() => navigate(`/projects/${p.id}`)}
                />
              ))}
          </>
        )}
      </div>
    </div>
  );
}

function SectionTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "mt-2 mb-1 flex items-center px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground",
        className
      )}
    >
      {children}
    </div>
  );
}

function ProjectItem({
  id,
  name,
  type,
  active,
  onClick,
}: {
  id: string;
  name: string;
  type: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Link
      to={`/projects/${id}`}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-secondary",
        active && "bg-primary/15 text-primary"
      )}
    >
      <Folder className="h-3.5 w-3.5 flex-shrink-0" />
      <span className="flex-1 truncate">{name}</span>
      <Badge variant="outline" className="text-[9px] opacity-60">
        {typeLabel(type)}
      </Badge>
    </Link>
  );
}

function typeLabel(t: string) {
  return (
    { green: "绿建", sponge: "海绵", energy: "节能", other: "其他" }[t] ?? t
  );
}
