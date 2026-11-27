/**
 * 日历页面（侧边栏入口）— v2.6.12 / T-1061 重写 / v2.6.13 增强 / v2.6.16 增强
 *
 * 学习滴答清单日历（参考 docs/Reference/滴答清单/20260714_*.png）：
 * - 4 视图切换：年 / 月 / 周 / 日程
 * - 视图切换器位于内容区上方居中（CalendarViewSwitcher 组件）
 * - 顶部 TopBar 保留
 * - 集成 TaskFormDialog：+ 新建 / 点击日期时打开，due_date 预填
 * - 集成 TaskDetailPanel：点击任务时展开详情面板（与任务台一致）
 * - v2.6.13：日程视图任务右击 → TaskContextMenu（编辑 / 复制 / 置顶 / 移动 / 删除）
 * - v2.6.16：周视图点击 slot 区域 → 打开 TaskFormDialog 并预填 due_date 为该 slot 起始时间
 *
 * 数据流：
 * - useProjects + useTasks 拉取所有数据
 * - useUpdateTask 编辑任务
 * - useCreateTask 新建任务
 * - useDeleteTask / useMoveTask 提供右键菜单的删除 / 移动能力
 */
import { useState, useEffect } from "react";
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
import { TaskDetailPanel } from "@/components/features/tasks/TaskDetailPanel";
import {
  useTasks,
  useCreateTask,
  useUpdateTask,
  useDeleteTask,
  useMoveTask,
} from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useSettings } from "@/hooks/useSettings";
import { cnMonth, cnMonthRange, dateKey, startOfWeek, type WeekTimeSlot } from "@/lib/calendarGrid";
import type { Task } from "@/types/task";
import { useConfirm } from "@/components/ui/ConfirmDialog";

/** 当前视图的指示标签（用于 TopBar 副标题） */
function viewLabel(mode: CalendarViewMode, cursor: Date, hideWeekends = false): string {
  if (mode === "year") return `${cursor.getFullYear()} 年`;
  if (mode === "month") return cnMonth(cursor);
  if (mode === "week") {
    const s = startOfWeek(cursor);
    const e = new Date(s);
    // v2.32.2：隐藏周末时本周只到周五
    e.setDate(s.getDate() + (hideWeekends ? 4 : 6));
    return cnMonthRange(s, e);
  }
  return "日程";
}

export function CalendarPage() {
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  // v2.32.2：设置 → 通用 → 日历隐藏周末（月视图 / 周视图按此开关过滤周六、周日）
  const { data: settings } = useSettings();
  const hideWeekends = settings?.calendar_hide_weekends ?? false;
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const moveTask = useMoveTask();
  const confirm = useConfirm();

  // 视图模式：默认月视图
  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  // 光标日期
  const [cursor, setCursor] = useState<Date>(new Date());

  // 编辑/新建任务对话框
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  /** 新建时的预填 due_date（YYYY-MM-DDTHH:mm） */
  const [presetDueDate, setPresetDueDate] = useState<string | null>(null);

  // v2.6.13：任务详情面板（点击任务时打开，与任务台 Tasks.tsx 一致）
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  // 详情任务对象 + 项目名（用于面板 header）
  const detailTask = detailTaskId ? tasks.find((x) => x.id === detailTaskId) ?? null : null;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const detailProjectName = detailTask?.project_id
    ? projectMap.get(detailTask.project_id)?.name
    : "收件箱";

  // Esc 键关闭详情面板（与任务台 Tasks.tsx 一致）
  useEffect(() => {
    if (!detailTaskId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailTaskId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailTaskId]);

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
    setPresetDueDate(`${dateKey(date)}T00:00`);
    setEditingTask(null);
    setDialogOpen(true);
  };

  /**
   * 周视图点击 slot 区域（v2.6.16 用户需求）
   * - 预填 due_date 为该日期 + slot 起始时间（HH:mm）
   * - 例：点 2026-07-15 的 14:00 slot → 预填 "2026-07-15T14:00"
   */
  const handleSlotClick = (date: Date, slot: WeekTimeSlot) => {
    const hh = String(slot.startHour).padStart(2, "0");
    const mm = String(slot.startMinute).padStart(2, "0");
    setPresetDueDate(`${dateKey(date)}T${hh}:${mm}`);
    setEditingTask(null);
    setDialogOpen(true);
  };

  /** + 新建任务 */
  const handleCreate = () => {
    setPresetDueDate(null);
    setEditingTask(null);
    setDialogOpen(true);
  };

  // v2.6.13：日程视图的右键菜单回调
  const handleOpenDetail = (taskId: string) => {
    setDetailTaskId(taskId);
  };

  /** 置顶 / 取消置顶（v2.6.13：复用任务台语义） */
  const handlePin = (taskId: string) => {
    const t = tasks.find((x) => x.id === taskId);
    if (t) {
      updateTask.mutate({ id: taskId, input: { is_favorite: !t.is_favorite } });
    }
  };

  /** 移动到项目（v2.6.13：复用任务台语义） */
  const handleMove = (taskId: string, projectId: string | null) => {
    moveTask.mutate({ id: taskId, projectId });
  };

  /** 删除任务（v2.6.13：先确认再删） */
  const handleDelete = async (taskId: string) => {
    const t = tasks.find((x) => x.id === taskId);
    if (!t) return;
    const ok = await confirm({
      title: "删除任务",
      description: `确定删除任务「${t.title}」？\n\n此操作不可撤销。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (ok) {
      deleteTask.mutate(taskId);
      // 关闭详情面板（如果正在显示）
      setDetailTaskId((cur) => (cur === taskId ? null : cur));
    }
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
              {viewLabel(viewMode, cursor, hideWeekends)}
            </span>
          </div>
          <CalendarViewSwitcher value={viewMode} onChange={setViewMode} />
        </div>

        {/* 内容区：根据 viewMode 渲染 4 视图之一 */}
        <div className="flex-1 overflow-hidden p-3">
          <div className="h-full">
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
                hideWeekends={hideWeekends}
              />
            )}
            {viewMode === "week" && (
              <CalendarWeekView
                cursor={cursor}
                tasks={tasks}
                projects={projects}
                onEdit={handleEdit}
                onSlotClick={handleSlotClick}
                hideWeekends={hideWeekends}
              />
            )}
            {viewMode === "agenda" && (
              <CalendarAgendaView
                tasks={tasks}
                projects={projects}
                onEdit={handleEdit}
                onOpenDetail={handleOpenDetail}
                onDelete={handleDelete}
                onPin={handlePin}
                onMove={handleMove}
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
            const updated = await updateTask.mutateAsync({ id: editingTask.id, input: finalInput });
            return updated ?? null;
          } else {
            const created = await createTask.mutateAsync(finalInput);
            return created ?? null;
          }
        }}
      />

      {/* v2.6.13：任务详情面板（点击任务触发，Esc / 遮罩关闭） */}
      {detailTaskId && (
        <div
          className="fixed inset-0 z-30 bg-black/20"
          onClick={() => setDetailTaskId(null)}
          data-testid="task-detail-backdrop"
        />
      )}
      <TaskDetailPanel
        task={detailTask}
        projectName={detailProjectName}
        onClose={() => setDetailTaskId(null)}
        onEdit={(t) => {
          setDetailTaskId(null);
          setEditingTask(t);
          setDialogOpen(true);
        }}
      />
    </>
  );
}
