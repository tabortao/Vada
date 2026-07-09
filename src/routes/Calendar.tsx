/**
 * 日历页面（侧边栏入口）
 *
 * v1.9.0：从占位组件重写为完整月历视图。
 * - 拉取所有任务 + 所有项目
 * - 按项目颜色渲染任务标签（与任务台-日历 Tab 颜色一致）
 * - 点击任务标签打开编辑对话框
 */
import { useState } from "react";
import { TopBar } from "@/components/layout/TopBar";
import { CalendarView } from "@/components/features/tasks/CalendarView";
import { TaskFormDialog } from "@/components/features/tasks/TaskFormDialog";
import { useTasks, useUpdateTask } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import type { Task } from "@/types/task";

export function CalendarPage() {
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const updateTask = useUpdateTask();
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleEdit = (taskId: string) => {
    const t = tasks.find((x) => x.id === taskId);
    if (t) {
      setEditingTask(t);
      setDialogOpen(true);
    }
  };

  return (
    <>
      <TopBar title="日历" subtitle="按日期查看所有项目任务" />
      <div className="flex-1 overflow-hidden p-4" data-testid="calendar-page">
        <div className="mx-auto h-full max-w-6xl">
          <CalendarView tasks={tasks} projects={projects} onEdit={handleEdit} />
        </div>
      </div>

      <TaskFormDialog
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v);
          if (!v) setEditingTask(null);
        }}
        task={editingTask}
        projects={projects}
        onSubmit={async (input) => {
          if (editingTask) {
            await updateTask.mutateAsync({ id: editingTask.id, input });
          }
        }}
      />
    </>
  );
}
