import { useParams, Link, useNavigate } from "react-router-dom";
import { useProject, useProjectProgress, useArchiveProject, useDeleteProject } from "@/hooks/useProjects";
import { useTasks, useCreateTask, useUpdateTask, useCompleteTask, useDeleteTask } from "@/hooks/useTasks";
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
} from "lucide-react";
import { formatDate, PROJECT_TYPE_LABELS, PROJECT_PHASE_LABELS } from "@/lib/format";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { ProjectFormDialog } from "@/components/features/projects/ProjectFormDialog";
import { TaskItem } from "@/components/features/tasks/TaskItem";
import { TaskInputBar } from "@/components/features/tasks/TaskInputBar";
import { TaskFormDialog } from "@/components/features/tasks/TaskFormDialog";
import { PaymentSection } from "@/components/features/payments/PaymentSection";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";

export function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: project, isLoading } = useProject(id);
  const { data: progress } = useProjectProgress(id);
  const archiveProject = useArchiveProject();
  const deleteProject = useDeleteProject();
  const { data: tasks = [] } = useTasks({ project_id: id });
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const completeTask = useCompleteTask();
  const deleteTask = useDeleteTask();

  const [editOpen, setEditOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);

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
            <span>· {PROJECT_TYPE_LABELS[project.type]}</span>
            <span>· {PROJECT_PHASE_LABELS[project.phase]}</span>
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
                if (confirm(`确定删除项目"${project.name}"？\n\n项目文件夹将保留在磁盘上。`)) {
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
              <TabsTrigger value="review" disabled>
                <FileText className="mr-1 h-3.5 w-3.5" />
                复盘
              </TabsTrigger>
              <TabsTrigger value="notes" disabled>
                <StickyNote className="mr-1 h-3.5 w-3.5" />
                备注
              </TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="mt-4">
              <Card>
                <CardContent className="space-y-3 p-4 text-sm">
                  <InfoRow label="项目类型" value={PROJECT_TYPE_LABELS[project.type] ?? "—"} />
                  <InfoRow label="项目阶段" value={PROJECT_PHASE_LABELS[project.phase] ?? "—"} />
                  <InfoRow label="客户" value={project.client ?? "—"} />
                  <InfoRow label="物理路径" value={project.folder_path} mono />
                  <div>
                    <div className="text-xs text-muted-foreground">备注</div>
                    <div className="mt-1 whitespace-pre-wrap text-sm">
                      {project.notes || <span className="text-muted-foreground">暂无备注</span>}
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
                  project={project}
                />
              )}
            </TabsContent>

            <TabsContent value="contract" className="mt-4">
              <PaymentSection projectId={project.id} />
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>

      <ProjectFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        project={project}
        onSubmit={async () => {}}
      />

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
 * 项目内部任务看板：2 行 2 列布局。
 *
 * - 第 1 行：待办 + 进行中（grid-cols-2，始终展开）
 * - 第 2 行：已完成 + 已取消（grid-cols-2，可折叠，默认折叠）
 *
 * 与任务台 KanbanView 不同：项目内任务更聚焦于"看每个状态有哪些"，
 * 已完成 / 已取消的任务数量通常较多，默认折叠腾出空间给活跃任务。
 */
function ProjectTaskList({
  tasks,
  onComplete,
  onEdit,
  onDelete,
  project,
}: {
  tasks: Task[];
  onComplete: (t: Task) => void;
  onEdit: (t: Task) => void;
  onDelete: (t: Task) => void;
  project: Project;
}) {
  const todoTasks = tasks.filter((t) => t.status === "todo");
  const doingTasks = tasks.filter((t) => t.status === "doing");
  const doneTasks = tasks.filter((t) => t.status === "done");
  const cancelledTasks = tasks.filter((t) => t.status === "cancelled");

  return (
    <div className="space-y-3" data-testid="project-task-list">
      {/* 第 1 行：待办 + 进行中 */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <ProjectTaskColumn
          title="待办"
          tasks={todoTasks}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          project={project}
          testId="project-col-todo"
        />
        <ProjectTaskColumn
          title="进行中"
          tasks={doingTasks}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          project={project}
          testId="project-col-doing"
        />
      </div>

      {/* 第 2 行：已完成 + 已取消（默认折叠） */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <ProjectTaskColumn
          title="已完成"
          tasks={doneTasks}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          project={project}
          defaultCollapsed
          testId="project-col-done"
        />
        <ProjectTaskColumn
          title="已取消"
          tasks={cancelledTasks}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          project={project}
          defaultCollapsed
          testId="project-col-cancelled"
        />
      </div>
    </div>
  );
}

/**
 * 项目任务看板单列：标题 + 计数 + 可折叠。
 * - defaultCollapsed=true 的列（已完成 / 已取消）默认收起，点击标题展开
 * - 待办 / 进行中列始终展开
 */
function ProjectTaskColumn({
  title,
  tasks,
  onComplete,
  onEdit,
  onDelete,
  project,
  defaultCollapsed = false,
  testId,
}: {
  title: string;
  tasks: Task[];
  onComplete: (t: Task) => void;
  onEdit: (t: Task) => void;
  onDelete: (t: Task) => void;
  project: Project;
  defaultCollapsed?: boolean;
  testId: string;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  return (
    <div
      className="flex flex-col rounded-lg border border-border bg-card"
      data-testid={testId}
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
              <TaskItem
                key={t.id}
                task={t}
                onComplete={() => onComplete(t)}
                onEdit={() => onEdit(t)}
                onDelete={() => onDelete(t)}
                onMove={() => {}}
                projects={[project]}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

