import { useState, useMemo } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useProjects, useCreateProject, useUpdateProject, useArchiveProject, useDeleteProject, useReorderProjects } from "@/hooks/useProjects";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal } from "lucide-react";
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
  // v2.2.8：新建项目成功后用于缩略图延后上传
  const uploadAttachment = useUploadAttachment();
  // v2.3.0：全局自定义确认对话框
  const confirm = useConfirm();
  // v2.3.0：项目类型 / 阶段字典（用户可在「管理」中增删改）
  const typeLabels = useTaxonomyStore((s) => s.projectTypes);
  const phaseLabels = useTaxonomyStore((s) => s.projectPhases);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  // v2.2.8：已归档项目按年份折叠状态（默认全部折叠）
  const [expandedYears, setExpandedYears] = useState<Set<string>>(new Set());
  const toggleYear = (y: string) =>
    setExpandedYears((prev) => {
      const next = new Set(prev);
      next.has(y) ? next.delete(y) : next.add(y);
      return next;
    });

  // v2.25.0：项目页卡片拖拽排序（@dnd-kit）
  // - DndContext 包裹卡片网格，SortableContext 列出所有 active 项目 id
  // - 拖拽结束后用 `computeProjectReorderItems` 计算整体重排序列
  // - 调 `project_reorder` IPC 事务内逐条 UPDATE sort_order
  // - 已归档项目不参与（status='archived'，位于独立分组，不在 SortableContext）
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

  // v2.2.8：把已归档项目按归档年份分组（archived_at 年份，取不到时归 "未知"）
  const archivedByYear = useMemo(() => {
    const filtered = archived.filter((p) => p.status === "archived");
    const map = new Map<string, Project[]>();
    for (const p of filtered) {
      const year = p.archived_at
        ? String(new Date(p.archived_at).getFullYear())
        : "未知";
      if (!map.has(year)) map.set(year, []);
      map.get(year)!.push(p);
    }
    // 年份降序（最新在前）
    return Array.from(map.entries()).sort(([a, _a], [b, _b]) =>
      a === "未知" ? 1 : b === "未知" ? -1 : b.localeCompare(a)
    );
  }, [archived]);
  const archivedCount = archivedByYear.reduce((s, [_k, v]) => s + v.length, 0);

  // 项目进度的便捷查询
  const progressMap = new Map(
    (dashboard?.project_summaries ?? []).map((s) => [s.id, s])
  );

  const submit = async (input: ProjectInput) => {
    if (editing) {
      await updateProject.mutateAsync({ id: editing.id, input });
    } else {
      // v2.2.8：若选择了缩略图（本地路径），先创建项目，再把图片上传到「资料」目录，最后更新 thumbnail_path
      let thumbnailPath = input.thumbnail_path;
      const localThumbnail = thumbnailPath; // 暂存本地路径
      // 不含附件的项目先不带缩略图创建（避免 absolute_path 指向未复制文件）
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
          // 回写 thumbnail_path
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

  return (
    <>
      <TopBar
        title="项目管理"
        subtitle={`进行中 ${projects.length} · 已归档 ${archivedCount}`}
        right={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            data-testid="projects-new-btn"
          >
            <Plus className="h-3.5 w-3.5" />
            新建项目
          </Button>
        }
      />

      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-7xl p-6">
          {isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">加载中…</div>
          ) : projects.length === 0 && archivedCount === 0 ? (
            <Empty
              title="还没有项目"
              desc="点击右上角创建你的第一个项目"
              icon={<Folder className="h-12 w-12" />}
              cta={
                <Button
                  size="sm"
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                  data-testid="projects-empty-new-btn"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新建项目
                </Button>
              }
            />
          ) : (
            <>
              {/* v2.25.0：项目卡片拖拽排序（DndContext + SortableContext）
                  - 仅 active 项目在网格内参与排序
                  - 拖拽手柄 GripVertical 位于卡片左上角，hover 时显示
                  - 已归档项目在下方独立分组（不在 SortableContext 中），不参与重排 */}
              <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
                <SortableContext
                  items={projects.map((p) => p.id)}
                  strategy={rectSortingStrategy}
                >
                  <div
                    className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
                    data-testid="project-card-grid"
                  >
                    {projects.map((p) => {
                      const progress = progressMap.get(p.id);
                      return (
                        <SortableProjectCard
                          key={p.id}
                          project={p}
                          progress={progress}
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
                      );
                    })}
                  </div>
                </SortableContext>
              </DndContext>

              {/* v2.2.8：已归档项目按年份分组、默认折叠、显示各年数量 */}
              {archivedCount > 0 && (
                <div className="mt-10 space-y-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <Archive className="h-4 w-4" />
                    已归档项目（共 {archivedCount} 个）
                  </h2>
                  {archivedByYear.map(([year, list]) => {
                    const isOpen = expandedYears.has(year);
                    return (
                      <div key={year} className="rounded-md border border-border">
                        <button
                          type="button"
                          className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-muted/30"
                          onClick={() => toggleYear(year)}
                        >
                          <span className="flex items-center gap-2 text-sm font-medium">
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                            {year === "未知" ? "未知年份" : `${year} 年`}
                            <span className="ml-1 text-xs font-normal text-muted-foreground">
                              （{list.length}）
                            </span>
                          </span>
                        </button>
                        {isOpen && (
                          <div className="space-y-1 border-t border-border p-2">
                            {list.map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted/20"
                              >
                                <Link
                                  to={`/projects/${p.id}`}
                                  className="flex-1 truncate text-sm text-muted-foreground hover:underline"
                                >
                                  {p.name}
                                </Link>
                                <Button
                                  size="sm"
                                  variant="ghost"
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

/**
 * v2.25.0：可拖拽项目卡片
 *
 * - useSortable 注册可拖拽节点
 * - 拖拽手柄 GripVertical 位于卡片左上角，hover 时显示
 * - 点击卡片（非手柄区域）仍跳转到项目详情
 * - 「⋯」菜单与编辑/归档/删除按钮位于右上角，stopPropagation 避免误触
 * - isDragging 时降低不透明度给视觉反馈
 */
interface SortableProjectCardProps {
  project: Project;
  progress: ProjectSummary | undefined;
  detailId: string | undefined;
  navigate: ReturnType<typeof useNavigate>;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void | Promise<void>;
}

function SortableProjectCard({
  project: p,
  progress,
  detailId,
  navigate,
  onEdit,
  onArchive,
  onDelete,
}: SortableProjectCardProps) {
  // v2.25.0：useSortable 注册可拖拽节点
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: p.id });

  // v2.3.0：项目类型 / 阶段字典（用户可在「管理」中增删改）
  const typeLabels = useTaxonomyStore((s) => s.projectTypes);
  const phaseLabels = useTaxonomyStore((s) => s.projectPhases);

  return (
    <Card
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        ...(isDragging ? { opacity: 0.5 } : {}),
      }}
      className={cn(
        "group cursor-pointer transition-colors hover:border-primary/40",
        detailId === p.id && "border-primary",
      )}
      onClick={() => navigate(`/projects/${p.id}`)}
      data-testid={`project-card-${p.id}`}
    >
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div className="flex min-w-0 flex-1 items-start gap-1.5">
          {/* v2.25.0：拖拽手柄（hover 时显示；listeners 绑定到手柄）
              - 阻止 click 冒泡，避免点击手柄误跳转详情
              - 与侧边栏 ProjectItem 一致：opacity-0 group-hover:opacity-100 */}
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
            <CardTitle className="truncate">{p.name}</CardTitle>
            <CardDescription className="mt-1 flex flex-wrap gap-1">
              <Badge variant="outline" className="text-[10px]">
                {typeLabels[p.type] ?? p.type}
              </Badge>
              <Badge variant="secondary" className="text-[10px]">
                {phaseLabels[p.phase] ?? p.phase}
              </Badge>
            </CardDescription>
          </div>
        </div>
        <div onClick={(e) => e.stopPropagation()}>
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
      <CardContent>
        {p.client && (
          <div className="mb-2 text-xs text-muted-foreground">客户：{p.client}</div>
        )}
        {progress && (
          <>
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>任务进度</span>
              <span className="text-mono">
                {progress.progress.completed}/{progress.progress.total} · {progress.progress.completion_rate.toFixed(0)}%
              </span>
            </div>
            <Progress value={progress.progress.completion_rate} />
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              {/* v2.15.0 T-3063：未完成任务数（高亮显示） */}
              {p.task_count != null && p.task_count > 0 && (
                <span
                  className="font-medium text-primary"
                  data-testid="project-card-task-count"
                >
                  {p.task_count} 个未完成
                </span>
              )}
              <span>待办 {progress.todo_count}</span>
              {progress.overdue_count > 0 && (
                <span className="text-destructive">逾期 {progress.overdue_count}</span>
              )}
              {p.end_date && <span>预计 {formatDate(p.end_date)}</span>}
            </div>
          </>
        )}
        {/* v2.15.0 T-3063：dashboard 未加载时单独显示未完成任务数 */}
        {!progress && p.task_count != null && p.task_count > 0 && (
          <div
            className="text-[11px] font-medium text-primary"
            data-testid="project-card-task-count"
          >
            {p.task_count} 个未完成任务
          </div>
        )}
      </CardContent>
    </Card>
  );
}
