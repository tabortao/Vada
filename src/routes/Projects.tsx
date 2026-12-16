import { useState, useMemo } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useProjects, useCreateProject, useUpdateProject, useArchiveProject, useDeleteProject, useReorderProjects } from "@/hooks/useProjects";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import {
  Plus,
  Archive,
  Edit2,
  Trash2,
  Folder,
  ArchiveRestore,
  ChevronRight,
  ChevronDown,
  GripVertical,
  MoreHorizontal,
  Search,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { useTaxonomyStore } from "@/stores/taxonomy";
import { ProjectFormDialog } from "@/components/features/projects/ProjectFormDialog";
import { useDashboard } from "@/hooks/useDashboard";
import { useUploadAttachment } from "@/hooks/useAttachments";
import { Empty } from "@/components/features/common/Empty";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { cn } from "@/lib/cn";
import { computeProjectReorderItems } from "@/lib/projectReorder";
import { toast } from "sonner";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Project, ProjectInput } from "@/types/project";
import type { ProjectSummary } from "@/types/dashboard";

/** 状态筛选（v2.37.1） */
type StatusFilter = "active" | "archived" | "all";
/** 排序方式（v2.37.1） */
type SortKey = "default" | "priority" | "code";

export function Projects() {
  const navigate = useNavigate();
  const { id: detailId } = useParams();
  const { data: projects = [], isLoading } = useProjects(false);
  const { data: archived = [] } = useProjects(true);
  const createProject = useCreateProject();
  const updateProject = useUpdateProject();
  const archiveProject = useArchiveProject();
  const deleteProject = useDeleteProject();
  const { data: dashboard } = useDashboard();
  const uploadAttachment = useUploadAttachment();
  const confirm = useConfirm();
  const typeLabels = useTaxonomyStore((s) => s.projectTypes);
  const phaseLabels = useTaxonomyStore((s) => s.projectPhases);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [expandedYears, setExpandedYears] = useState<Set<string>>(new Set());
  const toggleYear = (y: string) =>
    setExpandedYears((prev) => {
      const next = new Set(prev);
      next.has(y) ? next.delete(y) : next.add(y);
      return next;
    });

  // v2.37.1：总览工具条——状态 / 分类 / 搜索 / 排序
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("default");

  const reorderProjects = useReorderProjects();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = projects.findIndex((p) => p.id === active.id);
    const newIndex = projects.findIndex((p) => p.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const items = computeProjectReorderItems(oldIndex, newIndex, projects);
    reorderProjects.mutate(items, {
      onError: (e) => toast.error(`重排失败：${e}`),
    });
  };

  // 已归档项目按归档年份分组（archived_at 年份，取不到时归 "未知"）
  const archivedByYear = useMemo(() => {
    const filtered = archived.filter((p) => p.status === "archived");
    const map = new Map<string, Project[]>();
    for (const p of filtered) {
      const year = p.archived_at ? String(new Date(p.archived_at).getFullYear()) : "未知";
      if (!map.has(year)) map.set(year, []);
      map.get(year)!.push(p);
    }
    return Array.from(map.entries()).sort(([a], [b]) =>
      a === "未知" ? 1 : b === "未知" ? -1 : b.localeCompare(a),
    );
  }, [archived]);
  const archivedCount = archivedByYear.reduce((s, [, v]) => s + v.length, 0);

  const progressMap = useMemo(
    () => new Map((dashboard?.project_summaries ?? []).map((s) => [s.id, s])),
    [dashboard],
  );

  // 分类选项（来自当前项目实际出现过的类型）
  const typeOptions = useMemo(() => {
    const keys = new Set<string>();
    for (const p of [...projects, ...archived]) keys.add(p.type);
    return Array.from(keys).map((k) => ({ value: k, label: typeLabels[k] ?? k }));
  }, [projects, archived, typeLabels]);

  // 筛选 + 排序（仅作用于 active 网格）
  const visibleProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = projects.filter((p) => {
      if (typeFilter !== "all" && p.type !== typeFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.code ?? "").toLowerCase().includes(q) ||
        (p.client ?? "").toLowerCase().includes(q)
      );
    });
    if (sortBy === "priority") {
      const weight = (p: Project) => {
        const s = progressMap.get(p.id);
        return s ? s.overdue_count * 1000 + s.todo_count * 10 : p.task_count ?? 0;
      };
      list = [...list].sort((a, b) => weight(b) - weight(a));
    } else if (sortBy === "code") {
      list = [...list].sort((a, b) => (a.code ?? "~").localeCompare(b.code ?? "~"));
    }
    return list;
  }, [projects, typeFilter, query, sortBy, progressMap]);

  const submit = async (input: ProjectInput) => {
    if (editing) {
      await updateProject.mutateAsync({ id: editing.id, input });
    } else {
      let thumbnailPath = input.thumbnail_path;
      const localThumbnail = thumbnailPath;
      const inputForCreate = { ...input, thumbnail_path: null };
      const p = await createProject.mutateAsync(inputForCreate);
      if (localThumbnail) {
        try {
          const att = await uploadAttachment.mutateAsync({
            project_id: p.id,
            task_id: null,
            source_path: localThumbnail,
            category: "reference",
          });
          thumbnailPath = att.absolute_path;
          await updateProject.mutateAsync({
            id: p.id,
            input: { ...input, thumbnail_path: thumbnailPath },
          });
        } catch (e) {
          // eslint-disable-next-line no-console
          console.error("项目缩略图上传失败:", e);
        }
      }
      navigate(`/projects/${p.id}`);
    }
    setEditing(null);
  };

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const showGrid = statusFilter !== "archived";
  const showArchived = statusFilter !== "active";
  const hasAny = projects.length > 0 || archivedCount > 0;

  return (
    <>
      <TopBar
        title="项目管理"
        subtitle={`进行中 ${projects.length} · 已归档 ${archivedCount}`}
        right={
          <Button size="sm" onClick={openNew} data-testid="projects-new-btn">
            <Plus className="h-3.5 w-3.5" />
            新建项目
          </Button>
        }
      />

      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-7xl p-6">
          {isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">加载中…</div>
          ) : !hasAny ? (
            <Empty
              title="还没有项目"
              desc="点击右上角创建你的第一个项目"
              icon={<Folder className="h-12 w-12" />}
              cta={
                <Button size="sm" onClick={openNew} data-testid="projects-empty-new-btn">
                  <Plus className="h-3.5 w-3.5" />
                  新建项目
                </Button>
              }
            />
          ) : (
            <>
              {/* v2.37.1：轻量工具条（状态 / 分类 / 搜索 / 排序） */}
              <div
                className="mb-4 flex flex-wrap items-center gap-2"
                data-testid="projects-toolbar"
              >
                <div className="flex rounded-lg bg-secondary/60 p-0.5">
                  {(
                    [
                      ["active", `进行中 ${projects.length}`],
                      ["archived", `已归档 ${archivedCount}`],
                      ["all", "全部"],
                    ] as Array<[StatusFilter, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStatusFilter(val)}
                      data-testid={`projects-filter-status-${val}`}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] transition-colors",
                        statusFilter === val
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTypeFilter("all")}
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10px] transition-colors",
                      typeFilter === "all"
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border/60 text-muted-foreground hover:border-primary/30",
                    )}
                  >
                    全部分类
                  </button>
                  {typeOptions.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setTypeFilter(t.value)}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] transition-colors",
                        typeFilter === t.value
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border/60 text-muted-foreground hover:border-primary/30",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="relative ml-auto w-44">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜索项目 / 编号 / 客户"
                    className="h-8 pl-7 text-xs"
                    data-testid="projects-search"
                  />
                </div>
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
                  <SelectTrigger
                    className="h-8 w-[132px] text-[11px]"
                    data-testid="projects-sort"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">默认排序</SelectItem>
                    <SelectItem value="priority">有待办优先</SelectItem>
                    <SelectItem value="code">按项目编号</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {showGrid &&
                (visibleProjects.length === 0 && projects.length > 0 ? (
                  <div className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
                    没有匹配当前筛选条件的项目
                  </div>
                ) : (
                  <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
                    <SortableContext
                      items={visibleProjects.map((p) => p.id)}
                      strategy={rectSortingStrategy}
                    >
                      <div
                        className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
                        data-testid="project-card-grid"
                      >
                        {visibleProjects.map((p) => (
                          <SortableProjectCard
                            key={p.id}
                            project={p}
                            progress={progressMap.get(p.id)}
                            detailId={detailId}
                            navigate={navigate}
                            onEdit={() => {
                              setEditing(p);
                              setFormOpen(true);
                            }}
                            onArchive={() => archiveProject.mutate({ id: p.id, archived: true })}
                            onDelete={async () => {
                              const ok = await confirm({
                                title: "删除项目",
                                description: `确定删除项目「${p.name}」？\n\n项目文件夹将保留在磁盘上。`,
                                variant: "danger",
                                confirmText: "确认删除",
                              });
                              if (ok) {
                                await deleteProject.mutateAsync({ id: p.id, deleteFolder: false });
                              }
                            }}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                ))}

              {/* 已归档项目按年份分组、默认折叠、显示各年数量 */}
              {showArchived && archivedCount > 0 && (
                <div className={cn("space-y-3", showGrid && "mt-10")}>
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <Archive className="h-4 w-4" />
                    已归档项目（共 {archivedCount} 个）
                  </h2>
                  {archivedByYear.map(([year, list]) => {
                    const isOpen = statusFilter === "archived" || expandedYears.has(year);
                    return (
                      <div key={year} className="rounded-lg border border-border/70">
                        <button
                          type="button"
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-secondary/30"
                          onClick={() => toggleYear(year)}
                        >
                          <span className="flex items-center gap-2 text-xs font-medium">
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                            {year === "未知" ? "未知年份" : `${year} 年`}
                            <span className="ml-1 text-[10px] font-normal tabular-nums text-muted-foreground">
                              （{list.length}）
                            </span>
                          </span>
                        </button>
                        {isOpen && (
                          <div className="space-y-1 border-t border-border/70 p-2">
                            {list.map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-secondary/30"
                              >
                                <Link
                                  to={`/projects/${p.id}`}
                                  className="flex-1 truncate text-xs text-muted-foreground hover:underline"
                                >
                                  {p.name}
                                </Link>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-[11px]"
                                  onClick={() => archiveProject.mutate({ id: p.id, archived: false })}
                                  title="取消归档"
                                >
                                  <ArchiveRestore className="mr-1 h-3 w-3" />
                                  取消归档
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>

      <ProjectFormDialog
        open={formOpen}
        onOpenChange={(v) => {
          setFormOpen(v);
          if (!v) setEditing(null);
        }}
        project={editing}
        onSubmit={submit}
      />
    </>
  );
}

interface SortableProjectCardProps {
  project: Project;
  progress: ProjectSummary | undefined;
  detailId: string | undefined;
  navigate: ReturnType<typeof useNavigate>;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void | Promise<void>;
}

/** 项目卡片（v2.37.1：统一三段式解剖结构，同排高度齐平） */
function SortableProjectCard({
  project: p,
  progress,
  detailId,
  navigate,
  onEdit,
  onArchive,
  onDelete,
}: SortableProjectCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: p.id });
  const typeLabels = useTaxonomyStore((s) => s.projectTypes);
  const phaseLabels = useTaxonomyStore((s) => s.projectPhases);

  const total = progress?.progress.total ?? 0;
  const hasTasks = progress ? total > 0 : (p.task_count ?? 0) > 0;

  return (
    <Card
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        ...(isDragging ? { opacity: 0.5 } : {}),
      }}
      className={cn(
        "group flex cursor-pointer flex-col border-border/60 transition-colors hover:border-primary/40",
        detailId === p.id && "border-primary",
      )}
      onClick={() => navigate(`/projects/${p.id}`)}
      data-testid={`project-card-${p.id}`}
    >
      <CardHeader className="flex-row items-start justify-between space-y-0 pb-2">
        <div className="flex min-w-0 flex-1 items-start gap-1.5">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="mt-0.5 flex h-5 w-3 flex-shrink-0 cursor-grab items-center justify-center text-muted-foreground/40 opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100 active:cursor-grabbing"
            data-testid={`project-card-drag-handle-${p.id}`}
            aria-label="拖拽排序"
            onClick={(e) => e.stopPropagation()}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
          <div className="min-w-0 flex-1">
            <CardTitle className="truncate text-sm">{p.name}</CardTitle>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              <span className="rounded-full bg-secondary/70 px-1.5 py-0.5 text-[9px] text-muted-foreground">
                {typeLabels[p.type] ?? p.type}
              </span>
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] text-primary">
                {phaseLabels[p.phase] ?? p.phase}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          {p.task_count != null && p.task_count > 0 && (
            <span
              className="flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] tabular-nums text-primary"
              data-testid="project-card-task-count"
              title={`${p.task_count} 个未完成任务`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {p.task_count}
            </span>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 opacity-0 group-hover:opacity-100"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <Edit2 className="mr-2 h-3.5 w-3.5" />
                编辑
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onArchive}>
                <Archive className="mr-2 h-3.5 w-3.5" />
                归档
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={onDelete}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-3.5 w-3.5" />
                删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-2 pt-0">
        {/* 中部：客户固定节奏行 */}
        <div className="min-h-[16px] truncate text-[11px] text-muted-foreground">
          {p.client ? `客户：${p.client}` : " "}
        </div>

        {/* 底部：统一进度区 */}
        <div className="mt-auto">
          {progress && hasTasks ? (
            <>
              <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
                <span>任务进度</span>
                <span className="tabular-nums">
                  {progress.progress.completed}/{progress.progress.total} ·{" "}
                  {progress.progress.completion_rate.toFixed(0)}%
                </span>
              </div>
              <Progress
                value={progress.progress.completion_rate}
                className="h-1 bg-secondary/70"
              />
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                <span>待办 {progress.todo_count}</span>
                {progress.overdue_count > 0 && (
                  <span className="text-destructive">逾期 {progress.overdue_count}</span>
                )}
                {p.end_date && <span>预计 {formatDate(p.end_date)}</span>}
              </div>
            </>
          ) : hasTasks ? (
            <div
              className="text-[11px] font-medium text-primary"
              data-testid="project-card-task-count"
            >
              {p.task_count} 个未完成任务
            </div>
          ) : (
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>暂无关联任务</span>
              <span className="flex items-center gap-0.5 rounded-full border border-border/60 px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-primary">
                <Plus className="h-2.5 w-2.5" />
                任务
              </span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
