/**
 * 日历页面（侧边栏入口）— v2.6.12 / T-1061 重写
 *
 * 学习滴答清单日历（参考 docs/Reference/滴答清单/20260714_*.png）：
 * - 4 视图切换：年 / 月 / 周 / 日程
 * - 视图切换器位于内容区上方居中（CalendarViewSwitcher 组件）
 * - 顶部 TopBar 保留
 * - 集成 TaskFormDialog：+ 新建 / 点击日期时打开，due_date 预填
 *
 * 数据流：
 * - useProjects + useTasks 拉取所有数据
 * - useUpdateTask 编辑任务
 * - useCreateTask 新建任务
 */
import { useState } from "react";
import { Plus, ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react";
import { TopBar } from "@/components/layout/TopBar";
import { Button } from "@/components/ui/button";
import { CalendarYearView } from "@/components/features/calendar/CalendarYearView";
import { CalendarMonthView } from "@/components/features/calendar/CalendarMonthView";
import { CalendarWeekView } from "@/components/features/calendar/CalendarWeekView";
import { CalendarAgendaView } from "@/components/features/calendar/CalendarAgendaView";
import {
  CalendarViewSwitcher,
  type CalendarViewMode,
} from "@/components/features/calendar/CalendarViewSwitcher";
import { TaskFormDialog } from "@/components/features/tasks/TaskFormDialog";
import { useTasks, useCreateTask, useUpdateTask } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { cnMonth, cnMonthRange, startOfWeek } from "@/lib/calendarGrid";
import type { Task } from "@/types/task";

/** 当前视图的指示标签（用于 TopBar 副标题） */
function viewLabel(mode: CalendarViewMode, cursor: Date): string {
  if (mode === "year") return `${cursor.getFullYear()} 年`;
  if (mode === "month") return cnMonth(cursor);
  if (mode === "week") {
    const s = startOfWeek(cursor);
    const e = new Date(s);
    e.setDate(s.getDate() + 6);
    return cnMonthRange(s, e);
  }
  return "日程";
}

export function CalendarPage() {
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();

  // 视图模式：默认月视图
  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  // 光标日期
  const [cursor, setCursor] = useState<Date>(new Date());

  // 编辑/新建任务对话框
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  /** 新建时的预填 due_date（YYYY-MM-DDTHH:mm） */
  const [presetDueDate, setPresetDueDate] = useState<string | null>(null);

  const handleEdit = (taskId: string) => {
    const t = tasks.find((x) => x.id === taskId);
    if (t) {
      setEditingTask(t);
      setPresetDueDate(null);
      setDialogOpen(true);
    }
  };

  /** 点击日期 → 打开新建对话框，due_date 预填为该日 00:00（本地） */
  const handleDayClick = (date: Date) => {
    // 格式 YYYY-MM-DDTHH:mm（datetime-local）
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    setPresetDueDate(`${y}-${m}-${d}T00:00`);
    setEditingTask(null);
    setDialogOpen(true);
  };

  /** + 新建任务 */
  const handleCreate = () => {
    setPresetDueDate(null);
    setEditingTask(null);
    setDialogOpen(true);
  };

  /** 上一期间：年减 1 / 月减 1 / 周减 7 天 / 日程减 1 月 */
  const handlePrev = () => {
    const d = new Date(cursor);
    if (viewMode === "year") d.setFullYear(d.getFullYear() - 1);
    else if (viewMode === "month") d.setMonth(d.getMonth() - 1);
    else if (viewMode === "week") d.setDate(d.getDate() - 7);
    else d.setMonth(d.getMonth() - 1); // agenda: 上一月
    setCursor(d);
  };

  /** 下一期间 */
  const handleNext = () => {
    const d = new Date(cursor);
    if (viewMode === "year") d.setFullYear(d.getFullYear() + 1);
    else if (viewMode === "month") d.setMonth(d.getMonth() + 1);
    else if (viewMode === "week") d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    setCursor(d);
  };

  /** 回到今天 */
  const handleToday = () => setCursor(new Date());

  return (
    <>
      <TopBar
        title="日历"
        subtitle="按日期查看所有项目任务"
        right={
          <Button size="sm" onClick={handleCreate} data-testid="cal-create-btn">
            <Plus className="h-3.5 w-3.5" />
            新建任务
          </Button>
        }
      />

      <div className="flex flex-1 flex-col overflow-hidden" data-testid="calendar-page">
        {/* 日期导航 + 视图切换器（上方居中） */}
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={handlePrev}
              aria-label="上一期间"
              data-testid="cal-prev-btn"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleToday}
              data-testid="cal-today-btn"
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              今天
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={handleNext}
              aria-label="下一期间"
              data-testid="cal-next-btn"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span
              className="ml-2 text-sm font-semibold tabular-nums"
              data-testid="cal-cursor-label"
            >
              {viewLabel(viewMode, cursor)}
            </span>
          </div>
          <CalendarViewSwitcher value={viewMode} onChange={setViewMode} />
        </div>

        {/* 内容区：根据 viewMode 渲染 4 视图之一 */}
        <div className="flex-1 overflow-auto p-4">
          <div className="mx-auto h-full max-w-6xl">
            {viewMode === "year" && (
              <CalendarYearView
                year={cursor.getFullYear()}
                tasks={tasks}
                onDayClick={handleDayClick}
              />
            )}
            {viewMode === "month" && (
              <CalendarMonthView
                cursor={cursor}
                tasks={tasks}
                projects={projects}
                onEdit={handleEdit}
                onDayClick={handleDayClick}
              />
            )}
            {viewMode === "week" && (
              <CalendarWeekView
                cursor={cursor}
                tasks={tasks}
                projects={projects}
                onEdit={handleEdit}
              />
            )}
            {viewMode === "agenda" && (
              <CalendarAgendaView
                tasks={tasks}
                projects={projects}
                onEdit={handleEdit}
              />
            )}
          </div>
        </div>
      </div>

      <TaskFormDialog
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v);
          if (!v) {
            setEditingTask(null);
            setPresetDueDate(null);
          }
        }}
        task={editingTask}
        projects={projects}
        onSubmit={async (input) => {
          // 如果是新建，且有预填 due_date，应用上去
          const finalInput = presetDueDate && !editingTask
            ? { ...input, due_date: presetDueDate }
            : input;
          if (editingTask) {
            await updateTask.mutateAsync({ id: editingTask.id, input: finalInput });
          } else {
            await createTask.mutateAsync(finalInput);
          }
        }}
      />
    </>
  );
}
