import { useState, useCallback } from "react";
import { X, Timer, Paperclip, Info, Edit, Hourglass, Folder, Calendar, Flag, Clock, History, FileText, Hash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { AttachmentPanel } from "@/components/features/attachments/AttachmentPanel";
import { SubTaskList } from "@/components/features/tasks/SubTaskList";
import { Empty } from "@/components/features/common/Empty";
import { useFocusStats, useStartFocus, useStopFocus, useTaskTimeline } from "@/hooks/useFocus";
import { useProject } from "@/hooks/useProjects";
import { useSettings } from "@/hooks/useSettings";
import { useUpdateTask, useSetTaskStatus } from "@/hooks/useTasks";
import { useTaskStatusOptions } from "@/hooks/useTaskStatuses";
import { useTags } from "@/hooks/useTags";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
import { Textarea } from "@/components/ui/textarea";
import { sendFloatingBallState } from "@/lib/floatingBall";
import {
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  formatDate,
  formatDateTime,
  isOverdue,
} from "@/lib/format";
import { POMODORO_MINUTES } from "@/types/focus";
import { cn } from "@/lib/cn";
import type { Task } from "@/types/task";
import type { FocusSession } from "@/types/focus";

interface Props {
  /** 当前展开的任务（null 则面板不显示） */
  task: Task | null;
  /** 项目名称（用于显示，fallback 来自 useProject） */
  projectName?: string;
  /** 关闭面板 */
  onClose: () => void;
  /** 点击「编辑」按钮（打开编辑对话框） */
  onEdit?: (task: Task) => void;
}

/**
 * 任务详情面板（v1.5.0 重构）
 *
 * - 右侧滑入（width 420px）
 * - 第 1 个 Tab（工作区）：上方显示项目附件（只读） + 下方专注启动器（仅两个图标入口，无停止按钮）
 * - 第 2 个 Tab（详情）：任务 + 项目的关键信息
 *   - 所属项目（名称 / 类型 / 阶段）
 *   - 项目描述
 *   - 任务优先级 / 截止时间 / 状态 / 预估 & 实际时长
 *   - 任务描述
 * - 启动专注后弹出桌面悬浮球，专注控制全部由悬浮球接管（单击暂停 / 双击结束）
 */
export function TaskDetailPanel({ task, projectName, onClose, onEdit }: Props) {
  const [tab, setTab] = useState<"workspace" | "details">("workspace");

  // 项目信息（用于显示项目名称 / 描述等）
  const { data: project } = useProject(task?.project_id ?? undefined);

  // 关键：当 task 为 null 时不挂载内层组件，避免 task 从 null 变为非 null 时
  // useTaskTimeline 中的 useQuery enabled 从 false 变为 true 导致
  // TanStack Query 内部 hook 数量变化，触发 "Rendered more hooks than during the previous render"。
  // 同时通过 key={task.id} 保证每次切换任务时内层组件完全重挂载。
  if (!task) return null;

  return (
    <TaskDetailPanelInner
      key={task.id}
      task={task}
      projectName={projectName}
      project={project}
      tab={tab}
      onTabChange={setTab}
      onClose={onClose}
      onEdit={onEdit}
    />
  );
}

/** 内层组件：仅在 task 非 null 时渲染，承接所有 hooks（包括 useTaskTimeline）。 */
function TaskDetailPanelInner({
  task,
  projectName,
  project,
  tab,
  onTabChange,
  onClose,
  onEdit,
}: {
  task: Task;
  projectName?: string;
  project: ReturnType<typeof useProject>["data"];
  tab: "workspace" | "details";
  onTabChange: (v: "workspace" | "details") => void;
  onClose: () => void;
  onEdit?: (task: Task) => void;
}) {
  const isDone = task.status === "done";
  const hasProject = !!task.project_id;
  const displayProjectName = projectName ?? project?.name ?? "收件箱";
  // 描述 inline 编辑
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState("");
  const updateTask = useUpdateTask();
  // v2.6.23 T-1077.4：标签数据（用于详情面板标签行）
  const { data: tags = [] } = useTags();

  /** 移除单个 tag：更新 task.tag_ids 数组 */
  const handleRemoveTag = useCallback(
    (tag: { id: string }) => {
      const next = (task.tag_ids ?? []).filter((id) => id !== tag.id);
      updateTask.mutate({ id: task.id, input: { tag_ids: next } });
    },
    [task.id, task.tag_ids, updateTask],
  );

  /** 保存描述 */
  const handleSaveDesc = useCallback(() => {
    const trimmed = descDraft.trim();
    if (trimmed !== (task.description ?? "")) {
      updateTask.mutate({ id: task.id, input: { description: trimmed || null } });
    }
    setIsEditingDesc(false);
  }, [descDraft, task.description, task.id, updateTask]);

  /** 进入编辑模式 */
  const handleStartEditDesc = useCallback(() => {
    setDescDraft(task.description ?? "");
    setIsEditingDesc(true);
  }, [task.description]);

  // 任务专注时间线（多次记录）— 内层组件仅在 task 非 null 时挂载，
  // useQuery 的 enabled 始终为 true，不会跨 render 变化。
  const { data: timeline = [] } = useTaskTimeline(task.id);

  // 合计专注时长（= timeline 所有 duration_min 之和，与 task.actual_minutes 保持同步）
  const totalFocusMin = timeline.reduce((s, r) => s + (r.duration_min || 0), 0);

  return (
    <>
      <aside
        role="dialog"
        aria-label="任务详情"
        className="fixed right-0 top-0 z-40 flex h-full w-[420px] max-w-[90vw] flex-col border-l border-border bg-card shadow-2xl animate-in slide-in-from-right"
        data-testid="task-detail-panel"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-border p-3">
          <div className="flex-1 min-w-0">
            <div className="mb-1 flex items-center gap-1.5">
              <span
                className={cn("h-2 w-2 flex-shrink-0 rounded-full")}
                style={{ background: PRIORITY_COLORS[task.priority] }}
                title={PRIORITY_LABELS[task.priority]}
              />
              <Badge variant="outline" className="text-[10px]">
                {displayProjectName}
              </Badge>
              {isDone && (
                <Badge variant="secondary" className="text-[10px]">
                  已完成
                </Badge>
              )}
              {task.due_date && isOverdue(task.due_date) && !isDone && (
                <Badge variant="destructive" className="text-[10px]">
                  逾期
                </Badge>
              )}
            </div>
            <h2
              className={cn(
                "text-sm font-medium leading-snug",
                isDone && "line-through text-muted-foreground"
              )}
              data-testid="task-detail-title"
            >
              {task.title}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {onEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => onEdit(task)}
                title="编辑任务（可上传附件）"
                data-testid="task-detail-edit"
              >
                <Edit className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onClose}
              title="关闭"
              data-testid="task-detail-close"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Tabs */}
        <Tabs
          value={tab}
          onValueChange={(v) => onTabChange(v as typeof tab)}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <TabsList className="mx-3 mt-2 grid grid-cols-2" data-testid="task-detail-tabs">
            <TabsTrigger value="workspace" data-testid="tab-workspace" className="text-xs">
              <Paperclip className="mr-1 h-3 w-3" />
              工作区
            </TabsTrigger>
            <TabsTrigger value="details" data-testid="tab-details" className="text-xs">
              <Info className="mr-1 h-3 w-3" />
              详情
            </TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            {/* forceMount 保证 inactive content 也保留在 DOM 中，
                避免 Radix 默认 unmount 后重新 mount 导致的测试环境/特定场景下
                tab 切换后内容不显示的问题。通过 tab 值控制显示。 */}
            <TabsContent
              value="workspace"
              className="mt-0 flex h-full flex-col gap-3"
              forceMount
              style={tab === "workspace" ? undefined : { display: "none" }}
            >
              {/* 顶部：描述（工作区 Tab 第一屏，点击可编辑，失焦自动保存） */}
              <div className="space-y-1" data-testid="workspace-description">
                <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  <FileText className="h-3 w-3" />
                  描述
                </p>
                {isEditingDesc ? (
                  <Textarea
                    value={descDraft}
                    onChange={(e) => setDescDraft(e.target.value)}
                    onBlur={handleSaveDesc}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setIsEditingDesc(false);
                      }
                    }}
                    placeholder="输入描述内容…"
                    rows={3}
                    className="text-xs"
                    autoFocus
                    data-testid="workspace-description-editor"
                  />
                ) : (
                  <div
                    className="cursor-text rounded-md border border-border bg-muted/30 p-2 text-xs"
                    onClick={handleStartEditDesc}
                    data-testid="workspace-description-text"
                  >
                    {task.description ? (
                      <p className="whitespace-pre-wrap break-words">
                        {task.description}
                      </p>
                    ) : (
                      <p className="text-muted-foreground">点击添加描述…</p>
                    )}
                  </div>
                )}
              </div>

              {/* 子任务列表 */}
              <SubTaskList taskId={task.id} />

              {/* 中间：附件（项目附件或收件箱附件） */}
              {hasProject ? (
                <AttachmentPanel
                  projectId={task.project_id!}
                  taskId={task.id}
                  title={`项目附件：${displayProjectName}`}
                  readonly
                />
              ) : (
                <AttachmentPanel
                  projectId="_inbox_"
                  taskId={task.id}
                  title="收件箱附件"
                  readonly
                />
              )}

              {/* 底部：专注启动器（仅两图标，无停止按钮） */}
              <FocusLauncher taskId={task.id} taskTitle={task.title} />
            </TabsContent>

            <TabsContent
              value="details"
              className="mt-0 space-y-4"
              forceMount
              style={tab === "details" ? undefined : { display: "none" }}
            >
              {/* 所属项目 */}
              {hasProject && project && (
                <div className="space-y-1.5" data-testid="task-detail-project">
                  <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    <Folder className="h-3 w-3" />
                    所属项目
                  </p>
                  <div className="rounded-md border border-border bg-muted/30 p-2 text-xs">
                    <div className="font-medium">{project.name}</div>
                    {project.notes && (
                      <p
                        className="mt-1 whitespace-pre-wrap break-words text-[11px] text-muted-foreground"
                        data-testid="task-detail-project-notes"
                      >
                        {project.notes}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* 任务关键信息 */}
              <div className="space-y-1" data-testid="task-detail-meta">
                <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  <Flag className="h-3 w-3" />
                  任务信息
                </p>
                <div className="space-y-1 text-xs">
                  <FieldRow label="优先级">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: PRIORITY_COLORS[task.priority] }}
                      />
                      {PRIORITY_LABELS[task.priority]}
                    </span>
                  </FieldRow>
                  <FieldRow label="开始时间">
                    {task.started_at ? (
                      <span>
                        <Clock className="mr-1 inline h-3 w-3" />
                        {formatDateTime(task.started_at)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">未设置</span>
                    )}
                  </FieldRow>
                  <FieldRow label="截止日期">
                    {task.due_date ? (
                      <span className={isOverdue(task.due_date) && !isDone ? "text-destructive" : ""}>
                        <Calendar className="mr-1 inline h-3 w-3" />
                        {formatDate(task.due_date)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">未设置</span>
                    )}
                  </FieldRow>
                  {/* 状态：下拉选择（todo / doing / done / cancelled） */}
                  <FieldRow label="状态">
                    <StatusSelect taskId={task.id} status={task.status} />
                  </FieldRow>
                  {/* v2.6.23 T-1077.4：标签行（可移除） */}
                  <FieldRow label="标签">
                    {task.tag_ids && task.tag_ids.length > 0 ? (
                      <TagBadgeList
                        tagIds={task.tag_ids}
                        tags={tags}
                        maxVisible={99}
                        onTagRemove={handleRemoveTag}
                        size="sm"
                      />
                    ) : (
                      <span className="text-muted-foreground">未设置</span>
                    )}
                  </FieldRow>
                  <FieldRow label="预估时长">
                    {task.estimated_minutes ? (
                      <span>{task.estimated_minutes} 分钟</span>
                    ) : (
                      <span className="text-muted-foreground">未设置</span>
                    )}
                  </FieldRow>
                  <FieldRow label="实际时长">
                    {task.actual_minutes ? (
                      <span>{task.actual_minutes} 分钟</span>
                    ) : (
                      <span className="text-muted-foreground">未设置</span>
                    )}
                  </FieldRow>
                </div>
              </div>

              {/* 任务花费时间（按专注记录） */}
              <div className="space-y-1.5" data-testid="task-detail-focus-timeline">
                <p className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  <History className="h-3 w-3" />
                  任务花费时间
                </p>
                <FocusTimeline
                  timeline={timeline}
                  totalFocusMin={totalFocusMin}
                  actualMinutes={task.actual_minutes ?? 0}
                />
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </aside>
    </>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-secondary/30">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground">{children}</span>
    </div>
  );
}

/**
 * 状态下拉选择器（任务详情面板内，v2.6.20 重构）
 *
 * - 选项：useTaskStatusOptions() 动态拉取（5 个默认 + 用户自定义）
 * - 选中即调用 `task_set_status` IPC，状态变更后由 React Query 刷新
 * - 触发器展示当前状态彩色图标 + 中文 label
 */
function StatusSelect({ taskId, status }: { taskId: string; status: string }) {
  const mutation = useSetTaskStatus();
  const statusOptions = useTaskStatusOptions();
  const current = statusOptions.find((s) => s.value === status);
  const currentColor = current?.color ?? "#5B5BD6";
  const currentLabel = current?.label ?? status;
  const currentIcon = current?.icon;

  return (
    <Select
      value={status}
      onValueChange={(v) => {
        mutation.mutate({ id: taskId, status: v });
      }}
    >
      <SelectTrigger
        className="h-7 w-[140px] text-xs"
        data-testid="task-status-select"
      >
        <SelectValue>
          <span className="flex items-center gap-1" style={{ color: currentColor }}>
            {currentIcon && !currentIcon.startsWith("lucide:") ? (
              <span className="text-sm leading-none">{currentIcon}</span>
            ) : (
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: currentColor }}
              />
            )}
            {currentLabel}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {statusOptions.length === 0 ? (
          <SelectItem value={status} disabled>
            加载中…
          </SelectItem>
        ) : (
          statusOptions.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              <span className="flex items-center gap-1" style={{ color: s.color }}>
                {s.icon && !s.icon.startsWith("lucide:") ? (
                  <span className="text-sm leading-none">{s.icon}</span>
                ) : (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: s.color }}
                  />
                )}
                {s.label}
              </span>
            </SelectItem>
          ))
        )}
      </SelectContent>
    </Select>
  );
}

/** 将分钟格式化为"X 小时 Y 分钟" / "Y 分钟" */
function fmtMin(min: number): string {
  if (min <= 0) return "0 分钟";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} 分钟`;
  if (m === 0) return `${h} 小时`;
  return `${h} 小时 ${m} 分钟`;
}

/** 专注模式中文标签 */
function modeLabel(mode: string | null): string {
  if (mode === "pomodoro") return "番茄钟";
  if (mode === "free") return "自由计时";
  return "专注";
}

/**
 * 任务花费时间（按多次专注记录 + 合计）。
 *
 * - 每条记录：日期、模式、本次专注分钟数（墙钟时长 − 暂停）
 * - 合计：所有记录的 duration_min 之和（与 task.actual_minutes 同步）
 */
function FocusTimeline({
  timeline,
  totalFocusMin,
  actualMinutes,
}: {
  timeline: FocusSession[];
  totalFocusMin: number;
  actualMinutes: number;
}) {
  if (timeline.length === 0) {
    return (
      <div
        className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground"
        data-testid="task-detail-focus-timeline-empty"
      >
        暂无专注记录。在工作区 Tab 启动专注，完成后会自动记录。
      </div>
    );
  }
  return (
    <div className="rounded-md border border-border" data-testid="task-detail-focus-timeline">
      <ul className="divide-y divide-border">
        {timeline.map((r, idx) => {
          // v2.2.8：同时展示开始时间、结束时间（进行中高亮）、时长三列，
          // 让用户一目了然看到「什么时候开始 / 什么时候结束 / 总共多久」。
          const ongoing = !r.ended_at;
          return (
            <li
              key={r.id}
              className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 px-2 py-1.5 text-xs"
              data-testid="task-detail-focus-record"
            >
              {/* 时间列：开始 → 结束（或进行中） */}
              <span className="flex items-center gap-1 truncate text-muted-foreground">
                <Clock className="h-3 w-3 shrink-0" />
                <span className="flex items-center gap-1 truncate">
                  <span data-testid="task-detail-focus-record-start">
                    {formatDateTime(r.started_at)}
                  </span>
                  <span className="text-muted-foreground/60">→</span>
                  {ongoing ? (
                    <Badge
                      variant="secondary"
                      className="h-4 px-1 text-[9px] font-normal"
                      data-testid="task-detail-focus-record-ongoing"
                    >
                      进行中
                    </Badge>
                  ) : (
                    <span data-testid="task-detail-focus-record-end">
                      {formatDateTime(r.ended_at!)}
                    </span>
                  )}
                </span>
              </span>
              {/* 模式标签 */}
              <Badge variant="outline" className="h-4 px-1 text-[9px] justify-self-center">
                {modeLabel(r.mode)}
              </Badge>
              {/* 时长 */}
              <span
                className="font-medium tabular-nums text-foreground justify-self-end"
                data-testid="task-detail-focus-record-min"
              >
                {r.duration_min} 分钟
              </span>
            </li>
          );
        })}
      </ul>
      {/* 合计条 */}
      <div className="flex items-center justify-between border-t border-border bg-muted/30 px-2 py-1.5 text-xs">
        <span className="font-medium text-foreground">
          总共已花费
          <span className="ml-1 text-[10px] text-muted-foreground">
            (共 {timeline.length} 次专注)
          </span>
        </span>
        <span
          className="font-semibold tabular-nums text-foreground"
          data-testid="task-detail-focus-total"
        >
          {fmtMin(totalFocusMin)}
        </span>
      </div>
    </div>
  );
}

/**
 * 任务详情面板底部：专注启动器（v1.5.0：仅两图标入口）
 *
 * - 番茄钟 + 自由计时 各一个图标按钮
 * - 点击图标 → 启动对应模式专注 session + 弹出桌面悬浮球
 * - 不显示停止按钮（专注控制全部由悬浮球接管：单击暂停 / 双击结束）
 * - 若当前任务已有运行中的 session，按钮显示「运行中」标记但仍可点击（启动新 session）
 */
function FocusLauncher({ taskId, taskTitle }: { taskId: string; taskTitle: string }) {
  const { data: stats } = useFocusStats();
  const { data: settings } = useSettings();
  const startMutation = useStartFocus();
  const stopMutation = useStopFocus();

  const current = stats?.current_session ?? null;
  const isThisTask = current !== null && current.task_id === taskId;
  const mode = current?.mode ?? null;

  // 番茄钟时长（分钟）：设置优先 → fallback 25
  const totalMin = Math.max(
    1,
    settings?.pomodoro_default_minutes ?? POMODORO_MINUTES
  );

  // 计算显示时间（用于推送到悬浮球）
  const startedAt = current?.started_at ? new Date(current.started_at).getTime() : 0;
  const pausedTotal = current?.paused_total_seconds ?? 0;
  // 暂停时，时间冻结在 paused_at
  const isPaused = !!current?.paused_at;
  const frozenAt = isPaused && current?.paused_at
    ? new Date(current.paused_at).getTime()
    : Date.now();
  const elapsedSec = isThisTask && startedAt
    ? Math.max(0, Math.floor((frozenAt - startedAt) / 1000) - pausedTotal)
    : 0;
  const displaySec =
    mode === "pomodoro"
      ? Math.max(0, totalMin * 60 - elapsedSec)
      : elapsedSec;

  // 启动专注
  // v2.2.5 修复：后端 focus_start 已直接弹出悬浮球，前端只需推送状态
  // 之前前端调用 openFloatingBall() 不可靠（IPC 可能静默失败），
  // 现在由后端在创建 session 后直接调用 show_floating_ball，确保原子性
  const handleStart = async (m: "pomodoro" | "free") => {
    if (!taskId) {
      alert("无法启动专注：未找到任务 ID");
      return;
    }
    try {
      // 如果当前有别的 session 在跑，先停掉它
      if (current && current.task_id !== taskId) {
        try {
          await stopMutation.mutateAsync({
            id: current.id,
            interrupted: true,
            interrupt_reason: "switch_task",
          });
        } catch {
          // 旧 session stop 失败（可能已结束），忽略继续创建新 session
        }
      }
      // 启动新 session（后端 focus_start 会直接弹出悬浮球窗口）
      const session = await startMutation.mutateAsync({ task_id: taskId, mode: m });
      // 推送初始状态给悬浮球（延迟 300ms 确保子窗口 listen 已注册）
      const totalSec = m === "pomodoro" ? totalMin * 60 : 0;
      setTimeout(() => {
        void sendFloatingBallState({
          mode: m,
          task_title: taskTitle,
          seconds: totalSec,
          total_seconds: totalSec,
          running: true,
          paused: false,
          session_id: session.id,
        });
      }, 300);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // eslint-disable-next-line no-console
      console.error("[FocusLauncher] handleStart failed:", e);
      // v2.2.6：把真实错误显示出来，方便用户反馈具体原因
      alert(`专注启动失败：${msg}`);
    }
  };

  // 同步时间到悬浮球（仅当本任务有 session 时）
  if (isThisTask) {
    void sendFloatingBallState({
      mode: mode as "pomodoro" | "free",
      task_title: taskTitle,
      seconds: displaySec,
      total_seconds: mode === "pomodoro" ? totalMin * 60 : 0,
      running: !isPaused,
      paused: isPaused,
      session_id: current.id,
    });
  }

  return (
    <div
      className="rounded-lg border border-border bg-card p-3"
      data-testid="focus-launcher"
    >
      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <Timer className="h-3 w-3" />
        专注
        {isThisTask && (
          <span
            className="ml-auto rounded-full bg-primary/20 px-1.5 py-0.5 text-[9px] font-medium text-primary"
            data-testid="focus-launcher-running-badge"
          >
            {isPaused ? "已暂停" : "运行中"}
          </span>
        )}
      </div>

      {/* 仅两图标入口（控制全部移到悬浮球） */}
      <div className="grid grid-cols-2 gap-2" data-testid="focus-launcher-icons">
        <button
          onClick={() => handleStart("pomodoro")}
          disabled={!taskId || startMutation.isPending}
          data-testid="focus-launcher-pomodoro"
          className={cn(
            "flex flex-col items-center gap-1 rounded-md border border-border bg-secondary/30 px-3 py-4 text-xs transition-colors",
            "hover:border-primary/50 hover:bg-primary/10 hover:text-primary",
            "disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-secondary/30 disabled:hover:text-current"
          )}
          title="启动番茄钟（倒计时）"
        >
          <Timer className="h-6 w-6" />
          <span className="font-medium">番茄钟</span>
          <span className="text-[10px] text-muted-foreground">{totalMin} 分钟</span>
        </button>
        <button
          onClick={() => handleStart("free")}
          disabled={!taskId || startMutation.isPending}
          data-testid="focus-launcher-free"
          className={cn(
            "flex flex-col items-center gap-1 rounded-md border border-border bg-secondary/30 px-3 py-4 text-xs transition-colors",
            "hover:border-primary/50 hover:bg-primary/10 hover:text-primary",
            "disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-secondary/30 disabled:hover:text-current"
          )}
          title="启动自由计时（正计时）"
        >
          <Hourglass className="h-6 w-6" />
          <span className="font-medium">自由计时</span>
          <span className="text-[10px] text-muted-foreground">正计时</span>
        </button>
      </div>
    </div>
  );
}
