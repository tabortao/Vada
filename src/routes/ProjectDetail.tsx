import { useParams, Link, useNavigate } from "react-router-dom";
import { useProject, useProjectProgress, useArchiveProject, useDeleteProject, useUpdateProject } from "@/hooks/useProjects";
import { useTasks, useCreateTask, useUpdateTask, useCompleteTask, useDeleteTask, useSetTaskStatus } from "@/hooks/useTasks";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
  X,
} from "lucide-react";
import { formatDate } from "@/lib/format";
import { useTaxonomyStore } from "@/stores/taxonomy";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState, useEffect } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cn } from "@/lib/cn";
import { ProjectFormDialog } from "@/components/features/projects/ProjectFormDialog";
import { TaskItem } from "@/components/features/tasks/TaskItem";
import { TaskInputBar } from "@/components/features/tasks/TaskInputBar";
import { TaskFormDialog } from "@/components/features/tasks/TaskFormDialog";
import { TaskDetailPanel } from "@/components/features/tasks/TaskDetailPanel";
import { AttachmentPanel } from "@/components/features/attachments/AttachmentPanel";
import { PaymentSection } from "@/components/features/payments/PaymentSection";
import { ProjectNotesPanel } from "@/components/features/projects/ProjectNotesPanel";
import { ProjectReviewsPanel } from "@/components/features/projects/ProjectReviewsPanel";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";

export function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: project, isLoading } = useProject(id);
  const { data: progress } = useProjectProgress(id);
  const archiveProject = useArchiveProject();
  const deleteProject = useDeleteProject();
  // v2.2.8：修复编辑提交空壳 mutation（原来传空函数导致 notes/任何字段不保存）
  const updateProject = useUpdateProject();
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

  return (
    <>
      <TopBar
        title={project.name}
        subtitle={
          <span className="flex items-center gap-2 text-xs">
            <Badge variant={project.status === "active" ? "default" : "secondary"}>
              {project.status === "active" ? "进行中" : "已归档"}
            </Badge>
            <span>· {typeLabels[project.type] ?? project.type}</span>
            <span>· {phaseLabels[project.phase] ?? project.phase}</span>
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
        <div className="mx-auto max-w-5xl space-y-4 p-6">
          {/* 顶部信息 */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="md:col-span-2">
              <CardContent className="p-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <InfoRow label="项目代号" value={project.code ?? "—"} />
                  <InfoRow label="客户" value={project.client ?? "—"} />
                  <InfoRow
                    label="起始日期"
                    value={project.start_date ? formatDate(project.start_date) : "—"}
                    icon={<Calendar className="h-3.5 w-3.5" />}
                  />
                  <InfoRow
                    label="截止日期"
                    value={project.end_date ? formatDate(project.end_date) : "—"}
                    icon={<Calendar className="h-3.5 w-3.5" />}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="mb-2 text-xs text-muted-foreground">任务进度</div>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-medium">
                    {progress?.completed ?? 0} / {progress?.total ?? 0}
                  </span>
                  <span className="text-mono text-muted-foreground">
                    {progress?.completion_rate.toFixed(0) ?? 0}%
                  </span>
                </div>
                <Progress value={progress?.completion_rate ?? 0} />
                <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                  <div>进行中 {progress?.in_progress ?? 0}</div>
                  <div>待办 {(progress?.total ?? 0) - (progress?.completed ?? 0) - (progress?.in_progress ?? 0)}</div>
                  <div className={(progress?.overdue ?? 0) > 0 ? "text-destructive" : ""}>
                    逾期 {progress?.overdue ?? 0}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="tasks">
            <TabsList>
              <TabsTrigger value="basic">基本信息</TabsTrigger>
              <TabsTrigger value="tasks">
                <ListChecks className="mr-1 h-3.5 w-3.5" />
                任务 ({tasks.length})
              </TabsTrigger>
              <TabsTrigger value="contract">
                <Receipt className="mr-1 h-3.5 w-3.5" />
                合同与收款
              </TabsTrigger>
              <TabsTrigger value="review">
                <FileText className="mr-1 h-3.5 w-3.5" />
                复盘
              </TabsTrigger>
              <TabsTrigger value="notes">
                <StickyNote className="mr-1 h-3.5 w-3.5" />
                备忘录
              </TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="mt-4">
              {/*
                v2.2.8：基本信息改为左右两栏布局：左侧字段，右侧项目缩略图。
                缩略图字段来自 project.thumbnail_path（绝对路径）。
              */}
              <Card>
                <CardContent className="p-4 text-sm">
                  <div className="flex gap-4">
                    <div className="flex-1 space-y-3">
                      {project.code && (
                        <InfoRow
                          label="项目编号"
                          value={project.code}
                        />
                      )}
                      <InfoRow label="项目类型" value={typeLabels[project.type] ?? "—"} />
                      <InfoRow label="项目阶段" value={phaseLabels[project.phase] ?? "—"} />
                      <InfoRow label="客户" value={project.client ?? "—"} />
                      <InfoRow label="物理路径" value={project.folder_path} mono />
                      <div>
                        <div className="text-xs text-muted-foreground">备注</div>
                        <div className="mt-1 whitespace-pre-wrap text-sm">
                          {project.notes || <span className="text-muted-foreground">暂无备注</span>}
                        </div>
                      </div>
                    </div>
                    {/* 项目缩略图（右侧，v2.2.8 可点击放大） */}
                    <div className="flex w-32 flex-shrink-0 flex-col items-center gap-1.5">
                      <button
                        type="button"
                        className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30 transition-opacity hover:opacity-80 disabled:opacity-100"
                        disabled={!project.thumbnail_path}
                        onClick={() =>
                          project.thumbnail_path && setThumbnailLightbox(project.thumbnail_path)
                        }
                        title={project.thumbnail_path ? "点击放大查看" : undefined}
                      >
                        {project.thumbnail_path ? (
                          <img
                            src={convertFileSrc(project.thumbnail_path)}
                            alt="项目缩略图"
                            className="h-full w-full object-cover"
                            data-testid="project-thumbnail"
                          />
                        ) : (
                          <span className="px-2 text-center text-[10px] text-muted-foreground">
                            未设置项目图
                          </span>
                        )}
                      </button>
                      <span className="text-[10px] text-muted-foreground">项目图片</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="tasks" className="mt-4 space-y-3">
              <div className="rounded-md border border-border bg-card p-3">
                <TaskInputBar
                  projects={[project]}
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

            <TabsContent value="contract" className="mt-4 space-y-4">
              <PaymentSection projectId={project.id} />
              {/* v2.2.8：项目合同附件（合同 PDF / 扫描件 / 补充协议等） */}
              <AttachmentPanel
                projectId={project.id}
                category="contract"
                title={`合同附件：${project.name}`}
              />
            </TabsContent>

            <TabsContent value="review" className="mt-4">
              <ProjectReviewsPanel projectId={project.id} />
            </TabsContent>

            <TabsContent value="notes" className="mt-4">
              <ProjectNotesPanel projectId={project.id} />
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>

      {/* v2.2.8：项目缩略图灯箱 */}
      {thumbnailLightbox && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm"
          onClick={() => setThumbnailLightbox(null)}
          data-testid="project-thumbnail-lightbox"
        >
          <button
            type="button"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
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
          if (!editingTask) return;
          await updateTask.mutateAsync({ id: editingTask.id, input });
        }}
      />

      {/* 任务详情面板：点击项目任务打开，与任务台保持一致 */}
      {/* 点击面板外部区域（遮罩）关闭面板 */}
      {detailTaskId && (
        <div
          className="fixed inset-0 z-30 bg-black/20"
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
 * 项目内部任务看板：2 行 2 列布局，支持拖拽切换任务状态。
 *
 * - 第 1 行：待办 + 进行中（始终展开）
 * - 第 2 行：已完成 + 已取消（可折叠，默认折叠）
 * - 拖拽（v1.9.0）：任务卡片可拖到不同状态列，松手调用 onMoveStatus 切换状态
 */
type ProjectTaskStatus = "todo" | "doing" | "done" | "cancelled";

const PROJECT_KANBAN_COLS: {
  key: ProjectTaskStatus;
  title: string;
  defaultCollapsed?: boolean;
  testId: string;
}[] = [
  { key: "todo", title: "待办", testId: "project-col-todo" },
  { key: "doing", title: "进行中", testId: "project-col-doing" },
  { key: "done", title: "已完成", defaultCollapsed: true, testId: "project-col-done" },
  { key: "cancelled", title: "已取消", defaultCollapsed: true, testId: "project-col-cancelled" },
];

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
  onMoveStatus?: (taskId: string, status: ProjectTaskStatus) => void;
  onOpenDetail?: (taskId: string) => void;
  project: Project;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ProjectTaskStatus | null>(null);

  const buckets: Record<ProjectTaskStatus, Task[]> = {
    todo: [],
    doing: [],
    done: [],
    cancelled: [],
  };
  for (const t of tasks) {
    const k = t.status as ProjectTaskStatus;
    if (buckets[k]) buckets[k].push(t);
  }

  const renderCol = (c: (typeof PROJECT_KANBAN_COLS)[number]) => (
    <ProjectTaskColumn
      key={c.key}
      statusKey={c.key}
      title={c.title}
      tasks={buckets[c.key]}
      onComplete={onComplete}
      onEdit={onEdit}
      onDelete={onDelete}
      onMoveStatus={onMoveStatus}
      onOpenDetail={onOpenDetail}
      project={project}
      defaultCollapsed={c.defaultCollapsed}
      testId={c.testId}
      draggingId={draggingId}
      setDraggingId={setDraggingId}
      isDragOver={dragOverCol === c.key}
      setDragOverCol={setDragOverCol}
    />
  );

  return (
    <div className="space-y-3" data-testid="project-task-list">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {PROJECT_KANBAN_COLS.slice(0, 2).map(renderCol)}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {PROJECT_KANBAN_COLS.slice(2).map(renderCol)}
      </div>
    </div>
  );
}

/**
 * 项目任务看板单列：标题 + 计数 + 可折叠 + 拖拽放置目标。
 * - defaultCollapsed=true 的列（已完成 / 已取消）默认收起，点击标题展开
 * - onMoveStatus 存在时，列容器成为 drop 目标，TaskItem 外层 draggable
 */
function ProjectTaskColumn({
  statusKey,
  title,
  tasks,
  onComplete,
  onEdit,
  onDelete,
  onMoveStatus,
  onOpenDetail,
  project,
  defaultCollapsed = false,
  testId,
  draggingId,
  setDraggingId,
  isDragOver,
  setDragOverCol,
}: {
  statusKey: ProjectTaskStatus;
  title: string;
  tasks: Task[];
  onComplete: (t: Task) => void;
  onEdit: (t: Task) => void;
  onDelete: (t: Task) => void;
  onMoveStatus?: (taskId: string, status: ProjectTaskStatus) => void;
  onOpenDetail?: (taskId: string) => void;
  project: Project;
  defaultCollapsed?: boolean;
  testId: string;
  draggingId: string | null;
  setDraggingId: (id: string | null) => void;
  isDragOver: boolean;
  setDragOverCol: (col: ProjectTaskStatus | null) => void;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  return (
    <div
      data-testid={testId}
      onDragOver={(e) => {
        if (!onMoveStatus) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        setDragOverCol(statusKey);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOverCol(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverCol(null);
        const tid = e.dataTransfer?.getData("text/plain") ?? "";
        if (tid && onMoveStatus) onMoveStatus(tid, statusKey);
        setDraggingId(null);
      }}
      className={cn(
        "flex flex-col rounded-lg border border-border bg-card transition-colors",
        isDragOver && "border-primary bg-primary/5 ring-1 ring-primary/30"
      )}
    >
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex items-center justify-between border-b border-border px-3 py-2 text-left text-xs font-medium hover:bg-secondary/40"
        aria-expanded={!collapsed}
      >
        <span className="flex items-center gap-1.5">
          {collapsed ? (
            <ChevronRight className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
          {title}
        </span>
        <span className="text-[10px] tabular-nums text-muted-foreground">{tasks.length}</span>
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

