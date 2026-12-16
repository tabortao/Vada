/**
 * ProjectView 项目周度复盘视图（v2.38.1 UI 重构）
 *
 * 严格保留 5 层业务层级：年 → 周 → 项目 → 状态 → 任务，
 * 但移除 5 层嵌套边框（「边框套娃」）：
 * - 年份：无框加粗章节标题行 + 年度汇总徽章
 * - 周：唯一主视觉卡片（rounded-xl 边框 + 轻阴影），头部含迷你完成进度条
 *       + `done/total 已完成` + 「复制本周完成清单」按钮
 * - 项目：周卡片内无框分组，细水平线分隔，项目色点 + 完成度
 * - 状态：无框，左侧细竖向树形引导线 + 轻量标题行（系统状态用 Lucide 图标）
 * - 任务：复用 TaskItem（highlightCompleted：本周已完成清晰可读，不再灰暗/删除线）
 *
 * 折叠状态仍按层级持久化到 localStorage，保持既有测试 testid 兼容。
 */
import { useEffect, useState, useMemo, type MouseEvent } from "react";
import {
  ChevronDown,
  ChevronRight,
  CalendarDays,
  CalendarOff,
  Copy,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { TaskItem } from "./TaskItem";
import { SystemStatusIcon } from "./SystemStatusIcon";
import {
  groupTasksByWeekProject,
  projectNameMapFromList,
  type ProjectGroup,
  type StatusGroup,
  type WeekGroup,
  type YearGroup,
} from "@/lib/groupByWeekProject";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { Empty } from "@/components/features/common/Empty";
import { cn } from "@/lib/cn";
import { useTaskStatusMap } from "@/hooks/useTaskStatuses";
import { resolveProjectColor, INBOX_COLOR } from "@/lib/projectColors";

interface Props {
  tasks: Task[];
  projects: Project[];
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, projectId: string | null) => void;
  onOpenDetail: (taskId: string) => void;
}

const STORAGE_KEY_YEAR = "tasks.projectTab.collapsedYears";
const STORAGE_KEY_WEEK = "tasks.projectTab.collapsedWeeks";
const STORAGE_KEY_PROJECT = "tasks.projectTab.collapsedProjects";
const STORAGE_KEY_STATUS = "tasks.projectTab.collapsedStatuses";

function readCollapsed(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function writeCollapsed(key: string, set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

function toggleKey(set: Set<string>, key: string): Set<string> {
  const next = new Set(set);
  next.has(key) ? next.delete(key) : next.add(key);
  return next;
}

function collectProjectTasks(p: ProjectGroup): Task[] {
  return p.statusGroups.length > 0
    ? p.statusGroups.flatMap((g) => g.tasks)
    : p.tasks;
}

function collectWeekTasks(w: WeekGroup): Task[] {
  return w.projects.flatMap(collectProjectTasks);
}

function collectYearTasks(y: YearGroup): Task[] {
  return y.weeks.flatMap(collectWeekTasks);
}

/** 周卡片头部：完成度迷你进度条（主题色，tabular-nums） */
function WeekProgress({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
      <span className="hidden h-1 w-16 overflow-hidden rounded-full bg-secondary sm:inline-block">
        <span
          className="block h-full rounded-full bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="tabular-nums">
        {done}/{total} 已完成
      </span>
    </span>
  );
}

export function ProjectView({
  tasks,
  projects,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
}: Props) {
  const [collapsedYears, setCollapsedYears] = useState<Set<string>>(() =>
    readCollapsed(STORAGE_KEY_YEAR),
  );
  const [collapsedWeeks, setCollapsedWeeks] = useState<Set<string>>(() =>
    readCollapsed(STORAGE_KEY_WEEK),
  );
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(() =>
    readCollapsed(STORAGE_KEY_PROJECT),
  );
  const [collapsedStatuses, setCollapsedStatuses] = useState<Set<string>>(() =>
    readCollapsed(STORAGE_KEY_STATUS),
  );

  useEffect(() => writeCollapsed(STORAGE_KEY_YEAR, collapsedYears), [collapsedYears]);
  useEffect(() => writeCollapsed(STORAGE_KEY_WEEK, collapsedWeeks), [collapsedWeeks]);
  useEffect(() => writeCollapsed(STORAGE_KEY_PROJECT, collapsedProjects), [collapsedProjects]);
  useEffect(() => writeCollapsed(STORAGE_KEY_STATUS, collapsedStatuses), [collapsedStatuses]);

  const projectNameMap = useMemo(() => projectNameMapFromList(projects), [projects]);
  const statusMap = useTaskStatusMap();
  const tree = useMemo(
    () => groupTasksByWeekProject(tasks, projectNameMap, statusMap),
    [tasks, projectNameMap, statusMap],
  );
  const completedValues = useMemo(() => {
    const set = new Set<string>(["done"]);
    for (const s of statusMap.values()) {
      if (s.kind === "completed") set.add(s.value);
    }
    return set;
  }, [statusMap]);

  if (tasks.length === 0) {
    return (
      <Empty
        title="没有任务"
        desc="在列表视图下创建新任务，或切换视图查看其它"
        icon={<CalendarDays className="h-8 w-8" />}
      />
    );
  }

  return (
    <div className="space-y-6" data-testid="project-view">
      {tree.map((yearGroup) => {
        const yearKey =
          yearGroup.year === null ? "y-noDate" : `y-${yearGroup.year}`;
        return (
          <YearSection
            key={yearGroup.year === null ? "_noDate" : `y-${yearGroup.year}`}
            yearGroup={yearGroup}
            projects={projects}
            onComplete={onComplete}
            onEdit={onEdit}
            onDelete={onDelete}
            onMove={onMove}
            onOpenDetail={onOpenDetail}
            isCollapsed={collapsedYears.has(yearKey)}
            onToggle={() =>
              setCollapsedYears((s) => toggleKey(s, yearKey))
            }
            collapsedWeeks={collapsedWeeks}
            onToggleWeek={(k) => setCollapsedWeeks((s) => toggleKey(s, k))}
            collapsedProjects={collapsedProjects}
            onToggleProject={(k) => setCollapsedProjects((s) => toggleKey(s, k))}
            collapsedStatuses={collapsedStatuses}
            onToggleStatus={(k) => setCollapsedStatuses((s) => toggleKey(s, k))}
            completedValues={completedValues}
            hasStatusMap={statusMap.size > 0}
          />
        );
      })}
    </div>
  );
}

function YearSection({
  yearGroup,
  projects,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  isCollapsed,
  onToggle,
  collapsedWeeks,
  onToggleWeek,
  collapsedProjects,
  onToggleProject,
  collapsedStatuses,
  onToggleStatus,
  completedValues,
  hasStatusMap,
}: {
  yearGroup: YearGroup;
  projects: Project[];
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, projectId: string | null) => void;
  onOpenDetail: (taskId: string) => void;
  isCollapsed: boolean;
  onToggle: () => void;
  collapsedWeeks: Set<string>;
  onToggleWeek: (key: string) => void;
  collapsedProjects: Set<string>;
  onToggleProject: (key: string) => void;
  collapsedStatuses: Set<string>;
  onToggleStatus: (key: string) => void;
  completedValues: Set<string>;
  hasStatusMap: boolean;
}) {
  const allTasks = collectYearTasks(yearGroup);
  const totalTasks = allTasks.length;
  const doneCount = allTasks.filter((t) => completedValues.has(t.status)).length;
  const isNoDate = yearGroup.year === null;

  return (
    <div data-testid={`project-year-${yearGroup.year ?? "noDate"}`}>
      {/* 第 1 层：年份 —— 无框加粗章节标题行 */}
      <button
        onClick={onToggle}
        className="mb-3 flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-secondary/30"
        data-testid={`project-year-toggle-${yearGroup.year ?? "noDate"}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
        {isNoDate ? (
          <CalendarOff className="h-4 w-4 text-muted-foreground" />
        ) : (
          <CalendarDays className="h-4 w-4 text-primary" />
        )}
        <span className="text-base font-semibold tabular-nums text-foreground">
          {isNoDate ? "无日期" : `${yearGroup.year} 年`}
        </span>
        <span className="ml-auto rounded-full bg-secondary/70 px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">
          {totalTasks} 任务 · {doneCount} 已完成
        </span>
      </button>

      {!isCollapsed && (
        <div className="space-y-3">
          {yearGroup.weeks.map((week) => {
            const weekKey =
              yearGroup.year === null
                ? "w-noDate"
                : `w-${yearGroup.year}-${week.week}`;
            return (
              <WeekSection
                key={weekKey}
                weekGroup={week}
                year={yearGroup.year}
                projects={projects}
                onComplete={onComplete}
                onEdit={onEdit}
                onDelete={onDelete}
                onMove={onMove}
                onOpenDetail={onOpenDetail}
                isCollapsed={collapsedWeeks.has(weekKey)}
                onToggle={() => onToggleWeek(weekKey)}
                collapsedProjects={collapsedProjects}
                onToggleProject={onToggleProject}
                collapsedStatuses={collapsedStatuses}
                onToggleStatus={onToggleStatus}
                completedValues={completedValues}
                hasStatusMap={hasStatusMap}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function WeekSection({
  weekGroup,
  year,
  projects,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  isCollapsed,
  onToggle,
  collapsedProjects,
  onToggleProject,
  collapsedStatuses,
  onToggleStatus,
  completedValues,
  hasStatusMap,
}: {
  weekGroup: WeekGroup;
  year: number | null;
  projects: Project[];
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, projectId: string | null) => void;
  onOpenDetail: (taskId: string) => void;
  isCollapsed: boolean;
  onToggle: () => void;
  collapsedProjects: Set<string>;
  onToggleProject: (key: string) => void;
  collapsedStatuses: Set<string>;
  onToggleStatus: (key: string) => void;
  completedValues: Set<string>;
  hasStatusMap: boolean;
}) {
  const allTasks = collectWeekTasks(weekGroup);
  const totalTasks = allTasks.length;
  const doneTasks = allTasks.filter((t) => completedValues.has(t.status));
  const doneCount = doneTasks.length;
  const isNoDate = year === null;

  /** 复制本周完成清单（Markdown 列表，按项目分组，便于直接粘贴写周报） */
  async function handleCopyWithList(e: MouseEvent) {
    e.stopPropagation();
    const lines: string[] = [`## ${weekGroup.label} 完成清单`, ""];
    for (const pg of weekGroup.projects) {
      const done = collectProjectTasks(pg).filter((t) =>
        completedValues.has(t.status),
      );
      if (done.length === 0) continue;
      lines.push(`### ${pg.projectName}`);
      for (const t of done) lines.push(`- [x] ${t.title}`);
      lines.push("");
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success(`已复制本周完成清单（${doneCount} 项）`);
    } catch {
      toast.error("复制失败，请检查剪贴板权限");
    }
  }

  return (
    <div
      data-testid={`project-week-${year ?? "noDate"}-${weekGroup.week}`}
      className="rounded-xl border border-border/60 bg-card shadow-sm"
    >
      {/* 第 2 层：周 —— 主视觉卡片头部 + 完成度进度条 + 复制清单 */}
      <div className="flex items-center gap-2 px-4 py-3">
        <button
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          data-testid={`project-week-toggle-${year ?? "noDate"}-${weekGroup.week}`}
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
          )}
          {isNoDate ? (
            <CalendarOff className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
          ) : (
            <CalendarDays className="h-3.5 w-3.5 flex-shrink-0 text-primary" />
          )}
          <span className="truncate text-sm font-semibold tabular-nums text-foreground">
            {weekGroup.label}
          </span>
        </button>
        <WeekProgress done={doneCount} total={totalTasks} />
        {doneCount > 0 && (
          <button
            type="button"
            onClick={(e) => void handleCopyWithList(e)}
            title="复制本周完成清单"
            aria-label="复制本周完成清单"
            data-testid={`project-week-copy-${year ?? "noDate"}-${weekGroup.week}`}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {!isCollapsed && (
        <div className="space-y-4 px-4 pb-4">
          {weekGroup.projects.map((pg, idx) => {
            const key =
              year === null
                ? `p-noDate-${pg.projectId}`
                : `p-${year}-${weekGroup.week}-${pg.projectId}`;
            return (
              <div
                key={key}
                className={cn(idx > 0 && "border-t border-border/40 pt-4")}
              >
                <ProjectSection
                  projectGroup={pg}
                  year={year}
                  week={weekGroup.week}
                  projects={projects}
                  onComplete={onComplete}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onMove={onMove}
                  onOpenDetail={onOpenDetail}
                  isCollapsed={collapsedProjects.has(key)}
                  onToggle={() => onToggleProject(key)}
                  completedValues={completedValues}
                  collapsedStatuses={collapsedStatuses}
                  onToggleStatus={onToggleStatus}
                  hasStatusMap={hasStatusMap}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ProjectSection({
  projectGroup,
  year,
  week,
  projects,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  isCollapsed,
  onToggle,
  completedValues,
  collapsedStatuses,
  onToggleStatus,
  hasStatusMap,
}: {
  projectGroup: ProjectGroup;
  year: number | null;
  week: number;
  projects: Project[];
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, projectId: string | null) => void;
  onOpenDetail: (taskId: string) => void;
  isCollapsed: boolean;
  onToggle: () => void;
  completedValues: Set<string>;
  collapsedStatuses: Set<string>;
  onToggleStatus: (key: string) => void;
  hasStatusMap: boolean;
}) {
  const isInbox = projectGroup.projectId === "_inbox";
  const project = projects.find((p) => p.id === projectGroup.projectId);
  const dotColor = project?.color
    ? resolveProjectColor(project.color)
    : isInbox
      ? INBOX_COLOR
      : "hsl(var(--muted-foreground))";
  const allTasks = collectProjectTasks(projectGroup);
  const total = allTasks.length;
  const doneCount = allTasks.filter((t) => completedValues.has(t.status)).length;

  const statusKey = (sv: string) =>
    year === null
      ? `s-noDate-${projectGroup.projectId}-${sv}`
      : `s-${year}-${week}-${projectGroup.projectId}-${sv}`;

  return (
    <div data-testid={`project-group-${year ?? "noDate"}-${week}-${projectGroup.projectId}`}>
      {/* 第 3 层：项目 —— 无框分组头：色点 + 名称 + 完成度 */}
      <button
        onClick={onToggle}
        className={cn(
          "flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-xs transition-colors hover:bg-secondary/30",
          isCollapsed && "text-muted-foreground",
        )}
        data-testid={`project-group-toggle-${year ?? "noDate"}-${week}-${projectGroup.projectId}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-3 w-3 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        )}
        <span
          className="h-2 w-2 flex-shrink-0 rounded-full"
          style={{ backgroundColor: dotColor }}
          aria-hidden
        />
        <span className="font-medium text-foreground">
          {projectGroup.projectName}
        </span>
        <span className="ml-auto flex items-center gap-1 text-[10px] tabular-nums text-muted-foreground">
          {doneCount}/{total} 完成
          {total > 0 && doneCount === total && (
            <Check className="h-3 w-3 text-primary" aria-hidden />
          )}
        </span>
      </button>

      {!isCollapsed && (
        <div
          className="mt-1.5 space-y-2 pl-4"
          data-testid={`project-group-tasks-${year ?? "noDate"}-${week}-${projectGroup.projectId}`}
        >
          {hasStatusMap && projectGroup.statusGroups.length > 0 ? (
            projectGroup.statusGroups.map((sg) => (
              <StatusGroupSection
                key={sg.statusValue}
                statusGroup={sg}
                isInbox={isInbox}
                projectName={projectGroup.projectName}
                isCollapsed={collapsedStatuses.has(statusKey(sg.statusValue))}
                onToggle={() => onToggleStatus(statusKey(sg.statusValue))}
                onComplete={onComplete}
                onEdit={onEdit}
                onDelete={onDelete}
                onMove={onMove}
                onOpenDetail={onOpenDetail}
                projects={projects}
                completed={completedValues.has(sg.statusValue)}
              />
            ))
          ) : (
            allTasks.map((t) => (
              <TaskItem
                key={t.id}
                task={t}
                projectName={isInbox ? "收件箱" : projectGroup.projectName}
                onComplete={() => onComplete(t)}
                onEdit={() => onEdit(t)}
                onDelete={() => onDelete(t)}
                onMove={(projectId) => onMove(t, projectId)}
                onOpenDetail={onOpenDetail}
                projects={projects}
                highlightCompleted
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 第 4/5 层：状态 + 任务
 * - 无外框，左侧细竖向树形引导线表达层级
 * - 系统状态使用 Lucide 图标（动森主题保留专属 emoji），自定义状态保留用户 emoji
 * - 本周已完成任务不再压暗 / 删除线（highlightCompleted），便于复盘时看清
 */
function StatusGroupSection({
  statusGroup,
  isInbox,
  projectName,
  isCollapsed,
  onToggle,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  projects,
  completed,
}: {
  statusGroup: StatusGroup;
  isInbox: boolean;
  projectName: string;
  isCollapsed: boolean;
  onToggle: () => void;
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, projectId: string | null) => void;
  onOpenDetail: (taskId: string) => void;
  projects: Project[];
  completed: boolean;
}) {
  const count = statusGroup.tasks.length;
  const doneCount = statusGroup.tasks.filter((t) => completed && t.status === statusGroup.statusValue).length;
  return (
    <div
      className="relative border-l border-border/70 pl-3"
      data-testid={`project-status-${statusGroup.statusValue}`}
    >
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-[11px] transition-colors hover:bg-secondary/30"
        data-testid={`project-status-toggle-${statusGroup.statusValue}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-3 w-3 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        )}
        <span
          data-testid={`project-status-icon-${statusGroup.statusValue}`}
          className={cn(
            "flex-shrink-0",
            completed ? "text-primary" : "text-muted-foreground",
          )}
        >
          <SystemStatusIcon
            value={statusGroup.statusValue}
            icon={statusGroup.statusIcon}
            completed={completed}
            className="h-3.5 w-3.5"
          />
        </span>
        <span
          className={cn(
            "font-medium",
            completed ? "text-foreground/80" : "text-foreground",
          )}
        >
          {statusGroup.statusLabel}
        </span>
        <span className="ml-auto rounded-full bg-secondary/70 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
          {completed && doneCount > 0 ? `${doneCount}` : `${count}`}
        </span>
      </button>
      {!isCollapsed && (
        <div className="mt-1 space-y-0.5 pb-1">
          {statusGroup.tasks.map((t) => (
            <TaskItem
              key={t.id}
              task={t}
              projectName={isInbox ? "收件箱" : projectName}
              onComplete={() => onComplete(t)}
              onEdit={() => onEdit(t)}
              onDelete={() => onDelete(t)}
              onMove={(projectId) => onMove(t, projectId)}
              onOpenDetail={onOpenDetail}
              projects={projects}
              highlightCompleted
            />
          ))}
        </div>
      )}
    </div>
  );
}
