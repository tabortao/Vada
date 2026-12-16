import { useParams, Link, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { useProject, useProjectProgress, useArchiveProject, useDeleteProject, useUpdateProject } from "@/hooks/useProjects";
import { useTasks, useCreateTask, useUpdateTask, useCompleteTask, useDeleteTask, useSetTaskStatus } from "@/hooks/useTasks";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  ArrowLeft,
  Archive,
  ArchiveRestore,
  Edit2,
  Trash2,
  FileText,
  ListChecks,
  Calendar,
  Receipt,
  StickyNote,
  BookOpen,
  X,
} from "lucide-react";
import { formatDate } from "@/lib/format";
import { useTaxonomyStore } from "@/stores/taxonomy";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState, useEffect, useMemo, useCallback } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { Copy, FolderOpen, ImagePlus } from "lucide-react";
import { cn } from "@/lib/cn";
import { utilOpen } from "@/lib/system";
import { useUploadAttachment } from "@/hooks/useAttachments";
import type { ProjectInput } from "@/types/project";
import { ProjectFormDialog } from "@/components/features/projects/ProjectFormDialog";
import { TaskItem } from "@/components/features/tasks/TaskItem";
import { TaskInputBar } from "@/components/features/tasks/TaskInputBar";
import { TaskFormDialog } from "@/components/features/tasks/TaskFormDialog";
import { TaskDetailPanel } from "@/components/features/tasks/TaskDetailPanel";
import { AttachmentPanel } from "@/components/features/attachments/AttachmentPanel";
import { PaymentSection } from "@/components/features/payments/PaymentSection";
import { ProjectNotesPanel } from "@/components/features/projects/ProjectNotesPanel";
import { ProjectDocsPanel } from "@/components/features/projects/ProjectDocsPanel";
import { ProjectReviewsPanel } from "@/components/features/projects/ProjectReviewsPanel";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { useTaskStatusMap, useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { buildStandardThenCustomOrder, STANDARD_STATUS_FALLBACK, type TaskStatusLite } from "@/lib/taskStatusOrder";

export function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: project, isLoading } = useProject(id);
  const { data: progress } = useProjectProgress(id);
  const archiveProject = useArchiveProject();
  const deleteProject = useDeleteProject();
  // v2.2.8：修复编辑提交空壳 mutation（原来传空函数导致 notes/任何字段不保存）
  const updateProject = useUpdateProject();
  const uploadAttachment = useUploadAttachment();
  const [coverUploading, setCoverUploading] = useState(false);
  const { data: tasks = [] } = useTasks({ project_id: id });
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const completeTask = useCompleteTask();
  const deleteTask = useDeleteTask();
  const setTaskStatus = useSetTaskStatus();
  // v2.3.0：全局自定义确认对话框
  const confirm = useConfirm();
  // v2.3.0：项目类型 / 阶段字典（用户可在「管理」中增删改）
  const typeLabels = useTaxonomyStore((s) => s.projectTypes);
  const phaseLabels = useTaxonomyStore((s) => s.projectPhases);

  const [editOpen, setEditOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  // v2.2.8：项目缩略图灯箱
  const [thumbnailLightbox, setThumbnailLightbox] = useState<string | null>(null);
  // v2.8.1：当前 tab（受控模式），初始值取自 URL ?tab=
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (() => {
    const t = searchParams.get("tab");
    if (t === "basic" || t === "tasks" || t === "contract" || t === "docs" || t === "review" || t === "notes") return t;
    return "tasks";
  })();
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const jumpNoteId = searchParams.get("note");
  const jumpReviewId = searchParams.get("review");
  // v2.29.0：任务详情「关联文档」跳转 → ?tab=docs&doc=<id>
  // 依赖 location.key：即使目标 URL 与当前相同（例如从任务面板再次打开同一文档），也切回文档页
  const location = useLocation();
  const jumpDocId = searchParams.get("doc");
  useEffect(() => {
    if (!jumpDocId) return;
    setActiveTab("docs");
    setDetailTaskId(null);
  }, [jumpDocId, location.key]);
  // v2.29.0：切换文档时同步 URL，便于任务侧直接跳转到指定页面
  const handleSelectDoc = useCallback(
    (docId: string | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (docId) next.set("doc", docId);
          else next.delete("doc");
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  // 跳转后清空 URL 参数（保留其余）
  useEffect(() => {
    if (!jumpNoteId && !jumpReviewId) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (jumpNoteId) next.delete("note");
        if (jumpReviewId) next.delete("review");
        return next;
      },
      { replace: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpNoteId, jumpReviewId]);
  // 滚动到目标卡片
  useEffect(() => {
    if (!jumpNoteId && !jumpReviewId) return;
    // 给子组件一个 tick 渲染
    const id = window.setTimeout(() => {
      const sel = jumpNoteId
        ? `[data-note-id="${jumpNoteId}"]`
        : `[data-review-id="${jumpReviewId}"]`;
      const el = document.querySelector(sel) as HTMLElement | null;
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      // 视觉高亮
      if (el) {
        el.classList.add("ring-2", "ring-primary/60");
        window.setTimeout(() => {
          el.classList.remove("ring-2", "ring-primary/60");
        }, 2000);
      }
    }, 250);
    return () => window.clearTimeout(id);
  }, [jumpNoteId, jumpReviewId, activeTab]);

  // Esc 关闭缩略图灯箱
  useEffect(() => {
    if (!thumbnailLightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setThumbnailLightbox(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [thumbnailLightbox]);

  // 详情面板任务对象
  const detailTask = detailTaskId ? tasks.find((x) => x.id === detailTaskId) ?? null : null;

  // Esc 键关闭详情面板
  useEffect(() => {
    if (!detailTaskId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailTaskId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailTaskId]);

  if (isLoading) {
    return (
      <>
        <TopBar title="加载中…" />
        <div className="flex-1 p-6 text-sm text-muted-foreground">加载项目数据…</div>
      </>
    );
  }
  if (!project) {
    return (
      <>
        <TopBar title="未找到项目" />
        <div className="flex-1 p-6">
          <p className="text-sm text-muted-foreground">项目不存在或已被删除</p>
          <Button asChild className="mt-3">
            <Link to="/projects">返回项目列表</Link>
          </Button>
        </div>
      </>
    );
  }

  /** 构造完整 ProjectInput（避免只传局部字段把其它字段覆盖为空） */
  function toProjectInput(
    p: Project,
    thumbnailPath: string | null,
  ): ProjectInput {
    return {
      name: p.name,
      code: p.code ?? null,
      type: p.type,
      phase: p.phase,
      client: p.client ?? null,
      start_date: p.start_date ?? null,
      end_date: p.end_date ?? null,
      notes: p.notes ?? null,
      color: p.color ?? null,
      thumbnail_path: thumbnailPath,
    };
  }

  /** 复制物理路径 */
  async function handleCopyPath() {
    try {
      await navigator.clipboard.writeText(project!.folder_path);
      toast.success("路径已复制");
    } catch {
      toast.error("复制失败，请手动选择路径复制");
    }
  }

  /** 用系统文件管理器打开项目文件夹 */
  async function handleOpenFolder() {
    try {
      await utilOpen(project!.folder_path);
    } catch (e) {
      toast.error(`打开文件夹失败：${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** v2.37.1：点击封面区直接选择图片并设为项目封面 */
  async function handlePickCover() {
    try {
      const selected = await openDialog({
        multiple: false,
        directory: false,
        filters: [
          {
            name: "图片",
            extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp"],
          },
        ],
      });
      if (!selected || Array.isArray(selected)) return;
      setCoverUploading(true);
      const att = await uploadAttachment.mutateAsync({
        project_id: project!.id,
        task_id: null,
        source_path: selected,
        category: "reference",
      });
      await updateProject.mutateAsync({
        id: project!.id,
        input: toProjectInput(project!, att.absolute_path),
      });
      toast.success("封面已更新");
    } catch (e) {
      toast.error(`设置封面失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setCoverUploading(false);
    }
  }

  return (
    <>
      <TopBar
        title={
          <span className="flex items-center gap-2">
            <span className="truncate">{project.name}</span>
            <Badge
              variant={project.status === "active" ? "default" : "secondary"}
              className="h-4 px-1.5 text-[10px] font-normal"
            >
              {project.status === "active" ? "进行中" : "已归档"}
            </Badge>
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums">
            <span>{typeLabels[project.type] ?? project.type}</span>
            <span className="opacity-60">·</span>
            <span>{phaseLabels[project.phase] ?? project.phase}</span>
            <span className="opacity-60">·</span>
            <span className="inline-flex items-center gap-1">
              进度
              <span className="inline-block h-1 w-14 overflow-hidden rounded-full bg-secondary">
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${progress?.completion_rate ?? 0}%` }}
                />
              </span>
              <span className="text-foreground" data-testid="project-header-progress">
                {progress?.completed ?? 0}/{progress?.total ?? 0} ·{" "}
                {progress?.completion_rate.toFixed(0) ?? 0}%
              </span>
            </span>
            <span className="opacity-60">·</span>
            <span>
              待办{" "}
              {Math.max(
                0,
                (progress?.total ?? 0) -
                  (progress?.completed ?? 0) -
                  (progress?.in_progress ?? 0),
              )}
            </span>
            {(progress?.overdue ?? 0) > 0 && (
              <span className="text-destructive">逾期 {progress?.overdue}</span>
            )}
          </span>
        }
        right={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/projects")}
            >
              <ArrowLeft className="mr-1 h-3 w-3" />
              返回
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <Edit2 className="mr-1 h-3 w-3" />
              编辑
            </Button>
            {project.status === "active" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => archiveProject.mutate({ id: project.id, archived: true })}
              >
                <Archive className="mr-1 h-3 w-3" />
                归档
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => archiveProject.mutate({ id: project.id, archived: false })}
              >
                <ArchiveRestore className="mr-1 h-3 w-3" />
                取消归档
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={async () => {
                const ok = await confirm({
                  title: "删除项目",
                  description: `确定删除项目「${project.name}」？\n\n项目文件夹将保留在磁盘上。`,
                  variant: "danger",
                  confirmText: "确认删除",
                });
                if (ok) {
                  await deleteProject.mutateAsync({ id: project.id, deleteFolder: false });
                  navigate("/projects");
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        }
      />

      <ScrollArea className="flex-1">
        <div className="mx-auto flex h-full max-w-[1440px] flex-col px-6 pb-6 pt-0">
          {/* Tabs（v2.37.1：一体化下划线 Tab，贴合摘要头） */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col">
            <TabsList className="h-auto w-full flex-shrink-0 justify-start gap-1 rounded-none border-b border-border bg-transparent p-0">
              <TabsTrigger
                value="basic"
                className="relative rounded-none border-b-2 border-transparent bg-transparent px-3 py-2 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                基本信息
              </TabsTrigger>
              <TabsTrigger
                value="tasks"
                className="relative rounded-none border-b-2 border-transparent bg-transparent px-3 py-2 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <ListChecks className="mr-1 h-3.5 w-3.5" />
                任务 ({tasks.length})
              </TabsTrigger>
              <TabsTrigger
                value="contract"
                className="relative rounded-none border-b-2 border-transparent bg-transparent px-3 py-2 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <Receipt className="mr-1 h-3.5 w-3.5" />
                合同与收款
              </TabsTrigger>
              <TabsTrigger
                value="docs"
                className="relative rounded-none border-b-2 border-transparent bg-transparent px-3 py-2 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <BookOpen className="mr-1 h-3.5 w-3.5" />
                项目文档
              </TabsTrigger>
              <TabsTrigger
                value="review"
                className="relative rounded-none border-b-2 border-transparent bg-transparent px-3 py-2 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <FileText className="mr-1 h-3.5 w-3.5" />
                复盘
              </TabsTrigger>
              <TabsTrigger
                value="notes"
                className="relative rounded-none border-b-2 border-transparent bg-transparent px-3 py-2 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <StickyNote className="mr-1 h-3.5 w-3.5" />
                备忘录
              </TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="mt-4 min-h-0">
              {/* v2.37.1：项目档案（左 7 列键值对 + 右 3 列封面），左右等高等高视觉 */}
              <div className="mx-auto w-full max-w-[1040px]">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
                  <Card className="border-border/60 shadow-sm">
                    <CardContent className="p-4 text-sm">
                      <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                        <InfoRow label="项目代号" value={project.code ?? "—"} />
                        <InfoRow label="项目类型" value={typeLabels[project.type] ?? "—"} />
                        <InfoRow label="客户" value={project.client ?? "—"} />
                        <InfoRow label="项目阶段" value={phaseLabels[project.phase] ?? "—"} />
                        <InfoRow
                          label="起始日期"
                          value={project.start_date ? formatDate(project.start_date) : "—"}
                          icon={<Calendar className="h-3 w-3" />}
                        />
                        <InfoRow
                          label="截止日期"
                          value={project.end_date ? formatDate(project.end_date) : "—"}
                          icon={<Calendar className="h-3 w-3" />}
                        />
                        <div className="sm:col-span-2">
                          <div className="mb-1 text-xs text-muted-foreground">物理路径</div>
                          <div className="flex items-center gap-1.5 rounded-md bg-secondary/30 px-2 py-1.5">
                            <span className="min-w-0 flex-1 truncate text-mono text-xs">
                              {project.folder_path}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleOpenFolder()}
                              title="打开文件夹"
                              data-testid="project-open-folder"
                              className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyPath()}
                              title="复制路径"
                              data-testid="project-copy-path"
                              className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="mb-1 text-xs text-muted-foreground">备注</div>
                          <div className="min-h-[48px] whitespace-pre-wrap rounded-md bg-secondary/20 p-2 text-xs">
                            {project.notes || (
                              <span className="text-muted-foreground">暂无备注</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* 项目视觉封面：点击上传 / 有图可点击放大 */}
                  <div
                    className={cn(
                      "flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border p-4 text-center transition-colors",
                      project.thumbnail_path
                        ? "border-border/60 bg-card"
                        : "border-dashed border-border/80 bg-secondary/20 hover:border-primary/40",
                    )}
                    onClick={
                      project.thumbnail_path
                        ? () => setThumbnailLightbox(project.thumbnail_path!)
                        : () => void handlePickCover()
                    }
                    data-testid="project-cover"
                  >
                    {project.thumbnail_path ? (
                      <img
                        src={convertFileSrc(project.thumbnail_path)}
                        alt="项目封面"
                        className="h-full max-h-[260px] w-full rounded-lg object-cover"
                        data-testid="project-thumbnail"
                      />
                    ) : (
                      <>
                        <ImagePlus className="h-6 w-6 text-muted-foreground/60" />
                        <div className="text-[11px] text-muted-foreground">
                          {coverUploading ? "上传中…" : "点击设置项目封面"}
                        </div>
                      </>
                    )}
                    {project.thumbnail_path && (
                      <button
                        type="button"
                        className="rounded-full border border-border/60 px-2 py-0.5 text-[10px] text-muted-foreground hover:border-primary/40 hover:text-primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handlePickCover();
                        }}
                        disabled={coverUploading}
                      >
                        {coverUploading ? "上传中…" : "更换封面"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="tasks" className="mt-4 min-h-0 flex-1 space-y-3">
              <div className="rounded-lg border border-border/60 bg-card p-2.5 shadow-sm">
                <TaskInputBar
                  projects={[project]}
                  defaultProjectId={project.id}
                  hideProjectSelect
                  onCreate={async (input) => {
                    await createTask.mutateAsync({ ...input, project_id: project.id, inbox: false });
                  }}
                />
              </div>
              {tasks.length === 0 ? (
                <div className="rounded-md border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                  还没有任务，在上方输入框回车创建
                </div>
              ) : (
                <ProjectTaskList
                  tasks={tasks}
                  onComplete={(t) =>
                    completeTask.mutate({ id: t.id, complete: t.status !== "done" })
                  }
                  onEdit={(t) => {
                    setEditingTask(t);
                    setTaskDialogOpen(true);
                  }}
                  onDelete={(t) => deleteTask.mutate(t.id)}
                  onMoveStatus={(taskId, status) =>
                    setTaskStatus.mutate({ id: taskId, status })
                  }
                  onOpenDetail={(taskId) => setDetailTaskId(taskId)}
                  project={project}
                />
              )}
            </TabsContent>

            <TabsContent value="contract" className="mt-4 min-h-0">
              {/* v2.37.1：表单/内容流类 Tab 限制最大宽度，避免宽屏横向拉伸 */}
              <div className="mx-auto w-full max-w-[1040px] space-y-4">
                <PaymentSection projectId={project.id} />
                {/* 项目合同附件（合同 PDF / 扫描件 / 补充协议等） */}
                <AttachmentPanel
                  projectId={project.id}
                  category="contract"
                  title={`合同附件：${project.name}`}
                />
              </div>
            </TabsContent>

            <TabsContent value="docs" className="mt-4 min-h-0 flex-1">
              <ProjectDocsPanel
                projectId={project.id}
                tasks={tasks}
                selectedDocId={jumpDocId}
                onSelectDoc={handleSelectDoc}
                onOpenTask={(taskId) => setDetailTaskId(taskId)}
              />
            </TabsContent>

            <TabsContent value="review" className="mt-4 min-h-0">
              <div className="mx-auto w-full max-w-[960px]">
                <ProjectReviewsPanel projectId={project.id} />
              </div>
            </TabsContent>

            <TabsContent value="notes" className="mt-4 min-h-0">
              <div className="mx-auto w-full max-w-[960px]">
                <ProjectNotesPanel projectId={project.id} />
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>

      {/* v2.2.8：项目缩略图灯箱 */}
      {thumbnailLightbox && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/70 backdrop-blur-sm"
          onClick={() => setThumbnailLightbox(null)}
          data-testid="project-thumbnail-lightbox"
        >
          <button
            type="button"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-card/80 text-foreground hover:bg-card"
            onClick={() => setThumbnailLightbox(null)}
            title="关闭 (Esc)"
            data-testid="project-thumbnail-lightbox-close"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={convertFileSrc(thumbnailLightbox)}
            alt="项目缩略图"
            className="max-h-[90vh] max-w-[90vw] rounded-md object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            data-testid="project-thumbnail-lightbox-img"
          />
        </div>
      )}

      {/*
        v2.2.8：修复备注保存失败 —— 原来传了空函数 async () => {}，导致
        保存时无任何 mutation 发出。改用 useUpdateProject mutation（见组件顶部 hook）。
      */}
      {project && (
        <ProjectFormDialog
          key={project.id}
          open={editOpen}
          onOpenChange={setEditOpen}
          project={project}
          onSubmit={async (input) => {
            await updateProject.mutateAsync({ id: project.id, input });
          }}
        />
      )}

      <TaskFormDialog
        open={taskDialogOpen}
        onOpenChange={(v) => {
          setTaskDialogOpen(v);
          if (!v) setEditingTask(null);
        }}
        task={editingTask}
        projects={[project]}
        onSubmit={async (input) => {
          // editingTask 已经在 TaskItem 触发，这里仅刷新
          if (!editingTask) return null;
          const updated = await updateTask.mutateAsync({ id: editingTask.id, input });
          return updated ?? null;
        }}
      />

      {/* 任务详情面板：点击项目任务打开，与任务台保持一致 */}
      {/* 点击面板外部区域（遮罩）关闭面板 */}
      {detailTaskId && (
        <div
          className="fixed inset-0 z-30 bg-foreground/20"
          onClick={() => setDetailTaskId(null)}
          data-testid="task-detail-backdrop"
        />
      )}
      <TaskDetailPanel
        task={detailTask}
        projectName={project.name}
        onClose={() => setDetailTaskId(null)}
        onEdit={(t) => {
          setDetailTaskId(null);
          setEditingTask(t);
          setTaskDialogOpen(true);
        }}
      />
    </>
  );
}

function InfoRow({
  label,
  value,
  icon,
  mono,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className={mono ? "text-mono text-xs" : ""}>{value}</div>
    </div>
  );
}

/**
 * 项目内部任务看板：按"5 标准状态 + 自定义"分组（v2.6.22 T-1073）
 *
 * - 列定义：从 task_statuses 字典动态生成
 *   - 5 标准（进行中 / 短期 / 长期 / 已完成 / 已取消）固定显示 + emoji 图标
 *   - 自定义状态按 sort_order 追加
 * - 每列：
 *   - 左侧显示状态 emoji + 3px 状态色竖线（与 ProjectView 状态分组保持一致）
 *   - 头部可点击折叠/展开（默认 active 展开，completed/cancelled 折叠）
 *   - 容器作为 drop 目标，TaskItem 拖拽切换状态
 *
 * v2.6.22 升级点：
 * - 之前 4 列硬编码（待办 / 进行中 / 已完成 / 已取消），与新 5 状态体系不符
 * - 现在改用字典驱动，5 标准 + 自定义
 */
type ProjectTaskStatus = string;

interface ProjectColumn extends TaskStatusLite {
  /** 是否是兜底 fallback（statusMap 缺失时） */
  isFallback: boolean;
}

/** 5 标准 fallback（statusMap 加载失败 / 字典缺失时使用） */
const FALLBACK_COLUMNS: ProjectColumn[] = (
  Object.values(STANDARD_STATUS_FALLBACK) as Array<{
    value: string; label: string; icon: string; color: string; kind: "active" | "completed" | "cancelled"; sort_order: number;
  }>
).map((s) => ({
  id: `fallback_${s.value}`,
  value: s.value,
  label: s.label,
  icon: s.icon,
  color: s.color,
  kind: s.kind,
  sort_order: s.sort_order,
  is_system: true,
  created_at: "2026-07-15T00:00:00Z",
  isFallback: true,
}));

/** 把 statusOptions 转为 ProjectColumn[]，并按"标准 5 状态 + 自定义"顺序排 */
function buildColumns(options: ReturnType<typeof useTaskStatusOptions>): ProjectColumn[] {
  if (options.length === 0) return FALLBACK_COLUMNS;
  return buildStandardThenCustomOrder(
    options.map((o) => ({
      id: o.value,
      value: o.value,
      label: o.label,
      icon: o.icon ?? "",
      color: o.color,
      kind: o.kind,
      sort_order: o.sort_order,
      is_system: o.is_system,
      created_at: "2026-07-15T00:00:00Z",
    })),
  ).map((s) => ({ ...s, isFallback: false }));
}

function ProjectTaskList({
  tasks,
  onComplete,
  onEdit,
  onDelete,
  onMoveStatus,
  onOpenDetail,
  project,
}: {
  tasks: Task[];
  onComplete: (t: Task) => void;
  onEdit: (t: Task) => void;
  onDelete: (t: Task) => void;
  onMoveStatus?: (taskId: string, status: string) => void;
  onOpenDetail?: (taskId: string) => void;
  project: Project;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ProjectTaskStatus | null>(null);

  // v2.6.22 T-1073：从状态字典拉取列定义（5 标准 + 自定义）
  const statusOptions = useTaskStatusOptions();
  const columns = useMemo(() => buildColumns(statusOptions), [statusOptions]);

  // 任务按 status value 分桶
  const buckets: Record<string, Task[]> = {};
  for (const c of columns) buckets[c.value] = [];
  for (const t of tasks) {
    if (!buckets[t.status]) buckets[t.status] = [];
    buckets[t.status].push(t);
  }

  return (
    <div
      className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3"
      data-testid="project-task-list"
    >
      {columns.map((c) => (
        <ProjectTaskColumn
          key={c.value}
          column={c}
          tasks={buckets[c.value] ?? []}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          onMoveStatus={onMoveStatus}
          onOpenDetail={onOpenDetail}
          project={project}
          draggingId={draggingId}
          setDraggingId={setDraggingId}
          isDragOver={dragOverCol === c.value}
          setDragOverCol={setDragOverCol}
        />
      ))}
    </div>
  );
}

/**
 * 项目任务看板单列：状态 emoji + 状态色条 + 标题 + 任务数 + 可折叠 + 拖拽放置目标。
 *
 * v2.6.22 T-1073：
 * - 状态 emoji 在左侧（用户可在状态管理中自定义）
 * - 3px 状态色竖线标识状态色
 * - completed / cancelled 状态的列默认折叠（与 ProjectView 保持一致）
 * - active / custom 状态的列默认展开
 */
function ProjectTaskColumn({
  column,
  tasks,
  onComplete,
  onEdit,
  onDelete,
  onMoveStatus,
  onOpenDetail,
  project,
  draggingId,
  setDraggingId,
  isDragOver,
  setDragOverCol,
}: {
  column: ProjectColumn;
  tasks: Task[];
  onComplete: (t: Task) => void;
  onEdit: (t: Task) => void;
  onDelete: (t: Task) => void;
  onMoveStatus?: (taskId: string, status: string) => void;
  onOpenDetail?: (taskId: string) => void;
  project: Project;
  draggingId: string | null;
  setDraggingId: (id: string | null) => void;
  isDragOver: boolean;
  setDragOverCol: (col: string | null) => void;
}) {
  // completed / cancelled 默认折叠；active / 其他默认展开
  const [collapsed, setCollapsed] = useState(
    column.kind === "completed" || column.kind === "cancelled",
  );

  return (
    <div
      data-testid={`project-col-${column.value}`}
      onDragOver={(e) => {
        if (!onMoveStatus) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        setDragOverCol(column.value);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOverCol(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverCol(null);
        const tid = e.dataTransfer?.getData("text/plain") ?? "";
        if (tid && onMoveStatus) onMoveStatus(tid, column.value);
        setDraggingId(null);
      }}
      className={cn(
        "flex flex-col rounded-lg border border-border bg-card transition-colors",
        isDragOver && "border-primary bg-primary/5 ring-1 ring-primary/30",
      )}
    >
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex items-center justify-between rounded-t-lg border-b border-border px-3 py-2 text-left text-xs font-medium hover:bg-secondary/40"
        aria-expanded={!collapsed}
        data-testid={`project-col-toggle-${column.value}`}
      >
        <span className="flex items-center gap-1.5">
          {collapsed ? (
            <ChevronRight className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
          {/* v2.6.22 T-1073：状态 emoji 图标（用户自定义） */}
          {column.icon && !column.icon.startsWith("lucide:") ? (
            <span
              className="text-sm leading-none"
              aria-hidden
              data-testid={`project-col-icon-${column.value}`}
            >
              {column.icon}
            </span>
          ) : null}
          {/* v2.6.22 T-1073：3px 状态色竖线 */}
          <span
            className="h-3 w-[3px] flex-shrink-0 rounded-full"
            style={{ backgroundColor: column.color }}
            aria-hidden
          />
          <span>{column.label}</span>
        </span>
        <span
          className="text-[10px] tabular-nums text-muted-foreground"
          data-testid={`project-col-count-${column.value}`}
        >
          {tasks.length}
        </span>
      </button>
      {!collapsed && (
        <div className="space-y-1 p-2">
          {tasks.length === 0 ? (
            <div className="rounded border border-dashed border-border py-4 text-center text-[10px] text-muted-foreground">
              暂无
            </div>
          ) : (
            tasks.map((t) => (
              <div
                key={t.id}
                draggable={!!onMoveStatus}
                onDragStart={(e) => {
                  if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", t.id);
                  }
                  setDraggingId(t.id);
                }}
                onDragEnd={() => setDraggingId(null)}
                className={cn(draggingId === t.id && "opacity-40")}
                data-testid={`project-task-draggable-${t.id}`}
              >
                <TaskItem
                  task={t}
                  onComplete={() => onComplete(t)}
                  onEdit={() => onEdit(t)}
                  onDelete={() => onDelete(t)}
                  onMove={() => {}}
                  onOpenDetail={onOpenDetail}
                  projects={[project]}
                />
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

