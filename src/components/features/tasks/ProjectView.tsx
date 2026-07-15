/**
 * ProjectView 组件（v2.1.0 新增，v2.6.21 T-1072 增强状态分组）
 *
 * 任务台-项目 Tab 视图：按 年-周-项目-状态 5 级层级展示。
 * 5 级全部可折叠（默认全部展开），用 localStorage 持久化。
 *
 * 数据源：
 * - tasks：任务列表
 * - projects：项目列表（用于解析 projectId → name）
 * - statusMap（v2.6.21 新增）：状态字典，启用后项目内按"5 标准 + 自定义"分组
 *
 * 交互：
 * - 折叠：点击各级标题的 chevron 按钮
 * - 完成任务：勾选 TaskItem
 * - 编辑：点击"编辑"按钮
 * - 删除：点击"删除"按钮
 * - 移动项目：菜单中选项目
 * - 打开详情：点击任务行
 */
import { useEffect, useState, useMemo } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Inbox,
  CalendarDays,
  CalendarOff,
} from "lucide-react";
import { TaskItem } from "./TaskItem";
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

interface Props {
  tasks: Task[];
  projects: Project[];
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, projectId: string | null) => void;
  onOpenDetail: (taskId: string) => void;
}

// 折叠偏好 key（v2.1.0 起）
const STORAGE_KEY_YEAR = "tasks.projectTab.collapsedYears";
const STORAGE_KEY_WEEK = "tasks.projectTab.collapsedWeeks";
const STORAGE_KEY_PROJECT = "tasks.projectTab.collapsedProjects";
// v2.6.21 T-1072：状态分组也支持独立折叠
const STORAGE_KEY_STATUS = "tasks.projectTab.collapsedStatuses";

/** 解析折叠 Set（从 localStorage 读 JSON 数组） */
function readCollapsed(key: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(arr);
  } catch {
    return new Set();
  }
}

/** 写入折叠 Set */
function writeCollapsed(key: string, set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {
    // ignore（隐私模式 / 配额满）
  }
}

/** 切换某个 key 在折叠 Set 中 */
function toggleKey(set: Set<string>, key: string): Set<string> {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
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
  const [collapsedYears, setCollapsedYears] = useState<Set<string>>(() => readCollapsed(STORAGE_KEY_YEAR));
  const [collapsedWeeks, setCollapsedWeeks] = useState<Set<string>>(() => readCollapsed(STORAGE_KEY_WEEK));
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(() => readCollapsed(STORAGE_KEY_PROJECT));
  const [collapsedStatuses, setCollapsedStatuses] = useState<Set<string>>(() => readCollapsed(STORAGE_KEY_STATUS));

  // 持久化
  useEffect(() => {
    writeCollapsed(STORAGE_KEY_YEAR, collapsedYears);
  }, [collapsedYears]);
  useEffect(() => {
    writeCollapsed(STORAGE_KEY_WEEK, collapsedWeeks);
  }, [collapsedWeeks]);
  useEffect(() => {
    writeCollapsed(STORAGE_KEY_PROJECT, collapsedProjects);
  }, [collapsedProjects]);
  useEffect(() => {
    writeCollapsed(STORAGE_KEY_STATUS, collapsedStatuses);
  }, [collapsedStatuses]);

  if (tasks.length === 0) {
    return (
      <Empty
        title="没有任务"
        desc="在列表视图下创建新任务，或切换视图查看其它"
        icon={<CalendarDays className="h-8 w-8" />}
      />
    );
  }

  const projectNameMap = projectNameMapFromList(projects);

  // v2.6.20：状态字典 → 启用"项目内按状态分组"（T-1072）
  const statusMap = useTaskStatusMap();
  const tree = useMemo(
    () => groupTasksByWeekProject(tasks, projectNameMap, statusMap),
    [tasks, projectNameMap, statusMap],
  );

  // v2.6.20：从状态字典拉取"已完成" value 集合（kind=completed），
  // 替代硬编码 `t.status === "done"`，保证用户改状态后统计不漏数。
  const completedValues = useMemo(() => {
    const set = new Set<string>(["done"]); // 兜底：首屏 statusMap 未加载
    for (const s of statusMap.values()) {
      if (s.kind === "completed") set.add(s.value);
    }
    return set;
  }, [statusMap]);

  return (
    <div className="space-y-4" data-testid="project-view">
      {tree.map((yearGroup) => (
        <YearSection
          key={yearGroup.year === null ? "_noDate" : `y-${yearGroup.year}`}
          yearGroup={yearGroup}
          projects={projects}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          onMove={onMove}
          onOpenDetail={onOpenDetail}
          isCollapsed={collapsedYears.has(
            yearGroup.year === null ? "y-noDate" : `y-${yearGroup.year}`
          )}
          onToggle={() =>
            setCollapsedYears((s) =>
              toggleKey(s, yearGroup.year === null ? "y-noDate" : `y-${yearGroup.year}`),
            )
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
      ))}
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
  /** v2.6.20：kind=completed 的 status value 集合（替代硬编码 "done"） */
  completedValues: Set<string>;
  /** v2.6.21：是否启用了状态分组（statusMap 是否加载到） */
  hasStatusMap: boolean;
}) {
  // 任务统计（v2.6.21：兼容 statusGroups 和 tasks 两种结构）
  const allTasks = collectAllTasks(yearGroup);
  const totalTasks = allTasks.length;
  const doneCount = allTasks.filter((t) => completedValues.has(t.status)).length;
  const isNoDate = yearGroup.year === null;

  return (
    <div data-testid={`project-year-${yearGroup.year ?? "noDate"}`} className="space-y-2">
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-2 rounded-md border border-border bg-card/50 px-3 py-2 text-left transition-colors hover:bg-secondary/40"
        data-testid={`project-year-toggle-${yearGroup.year ?? "noDate"}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
        {/* v2.6.21：无日期组用 CalendarOff 图标 */}
        {isNoDate ? (
          <CalendarOff className="h-4 w-4 text-muted-foreground" />
        ) : (
          <CalendarDays className="h-4 w-4 text-primary" />
        )}
        <span className="text-base font-semibold tabular-nums text-foreground">
          {isNoDate ? "无日期" : `${yearGroup.year} 年`}
        </span>
        <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <span className="rounded bg-secondary px-1.5 py-0.5 tabular-nums">
            {totalTasks} 任务
          </span>
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
            {doneCount} 已完成
          </span>
        </span>
      </button>

      {!isCollapsed && (
        <div className="ml-2 space-y-3 border-l-2 border-border/50 pl-3">
          {yearGroup.weeks.map((week) => (
            <WeekSection
              key={
                yearGroup.year === null
                  ? `w-noDate`
                  : `w-${yearGroup.year}-${week.week}`
              }
              weekGroup={week}
              year={yearGroup.year}
              projects={projects}
              onComplete={onComplete}
              onEdit={onEdit}
              onDelete={onDelete}
              onMove={onMove}
              onOpenDetail={onOpenDetail}
              isCollapsed={
                yearGroup.year === null
                  ? collapsedWeeks.has("w-noDate")
                  : collapsedWeeks.has(`w-${yearGroup.year}-${week.week}`)
              }
              onToggle={() =>
                onToggleWeek(
                  yearGroup.year === null
                    ? "w-noDate"
                    : `w-${yearGroup.year}-${week.week}`,
                )
              }
              collapsedProjects={collapsedProjects}
              onToggleProject={onToggleProject}
              collapsedStatuses={collapsedStatuses}
              onToggleStatus={onToggleStatus}
              completedValues={completedValues}
              hasStatusMap={hasStatusMap}
            />
          ))}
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
  /** v2.6.20：kind=completed 的 status value 集合 */
  completedValues: Set<string>;
  hasStatusMap: boolean;
}) {
  const allTasks = collectAllTasksWeek(weekGroup);
  const totalTasks = allTasks.length;
  const doneCount = allTasks.filter((t) => completedValues.has(t.status)).length;
  const isNoDate = year === null;

  return (
    <div data-testid={`project-week-${year ?? "noDate"}-${weekGroup.week}`}>
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm transition-colors hover:bg-secondary/30"
        data-testid={`project-week-toggle-${year ?? "noDate"}-${weekGroup.week}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        )}
        {isNoDate ? (
          <CalendarOff className="h-3.5 w-3.5 text-muted-foreground" />
        ) : (
          <CalendarDays className="h-3.5 w-3.5 text-primary" />
        )}
        <span className="font-medium text-foreground">{weekGroup.label}</span>
        <span className="ml-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="rounded bg-secondary px-1.5 py-0.5 tabular-nums">
            {totalTasks} 任务
          </span>
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
            {doneCount} 完成
          </span>
        </span>
      </button>

      {!isCollapsed && (
        <div className="ml-3 space-y-2 border-l-2 border-border/30 pl-3">
          {weekGroup.projects.map((pg) => (
            <ProjectSection
              key={
                year === null
                  ? `p-noDate-${pg.projectId}`
                  : `p-${year}-${weekGroup.week}-${pg.projectId}`
              }
              projectGroup={pg}
              year={year}
              week={weekGroup.week}
              projects={projects}
              onComplete={onComplete}
              onEdit={onEdit}
              onDelete={onDelete}
              onMove={onMove}
              onOpenDetail={onOpenDetail}
              isCollapsed={
                year === null
                  ? collapsedProjects.has(`p-noDate-${pg.projectId}`)
                  : collapsedProjects.has(`p-${year}-${weekGroup.week}-${pg.projectId}`)
              }
              onToggle={() =>
                onToggleProject(
                  year === null
                    ? `p-noDate-${pg.projectId}`
                    : `p-${year}-${weekGroup.week}-${pg.projectId}`,
                )
              }
              completedValues={completedValues}
              collapsedStatuses={collapsedStatuses}
              onToggleStatus={onToggleStatus}
              hasStatusMap={hasStatusMap}
            />
          ))}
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
  /** v2.6.20：kind=completed 的 status value 集合 */
  completedValues: Set<string>;
  collapsedStatuses: Set<string>;
  onToggleStatus: (key: string) => void;
  hasStatusMap: boolean;
}) {
  const isInbox = projectGroup.projectId === "_inbox";
  const Icon = isInbox ? Inbox : isCollapsed ? Folder : FolderOpen;
  // 任务总数（v2.6.21：兼容 statusGroups 和 tasks 两种结构）
  const allTasks = collectProjectTasks(projectGroup);
  const total = allTasks.length;
  const doneCount = allTasks.filter((t) => completedValues.has(t.status)).length;
  const doneRate = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  // v2.6.21：状态分组键（含年份/周/项目 ID + statusValue 避免跨组冲突）
  const statusKey = (sv: string) =>
    year === null
      ? `s-noDate-${projectGroup.projectId}-${sv}`
      : `s-${year}-${week}-${projectGroup.projectId}-${sv}`;

  return (
    <div data-testid={`project-group-${year ?? "noDate"}-${week}-${projectGroup.projectId}`}>
      <button
        onClick={onToggle}
        className={cn(
          "flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-secondary/30",
          isCollapsed && "text-muted-foreground"
        )}
        data-testid={`project-group-toggle-${year ?? "noDate"}-${week}-${projectGroup.projectId}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-3 w-3" />
        ) : (
          <ChevronDown className="h-3 w-3" />
        )}
        <Icon className="h-3 w-3 text-primary" />
        <span className="font-medium">{projectGroup.projectName}</span>
        <span className="ml-auto flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span className="rounded bg-secondary px-1.5 py-0.5 tabular-nums">
            {doneCount}/{total}
          </span>
          {doneRate === 100 && total > 0 && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-600 dark:text-emerald-400">
              已完成
            </span>
          )}
        </span>
      </button>

      {!isCollapsed && (
        <div className="mt-1 space-y-2 pl-5" data-testid={`project-group-tasks-${year ?? "noDate"}-${week}-${projectGroup.projectId}`}>
          {hasStatusMap && projectGroup.statusGroups.length > 0 ? (
            // v2.6.21：启用状态分组时，按"5 标准 + 自定义"分组展示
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
              />
            ))
          ) : (
            // 旧行为（无状态分组时）：直接平铺 tasks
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
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

/**
 * v2.6.21 T-1072 新增：状态分组 section
 * - 左侧显示状态 emoji 图标（用户可在状态管理中改）
 * - 头部显示状态色背景条 + label + 任务数
 * - 可折叠，状态变更时自动重新挂载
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
}) {
  const count = statusGroup.tasks.length;
  return (
    <div
      className="rounded-md border border-border/50 bg-card/30"
      data-testid={`project-status-${statusGroup.statusValue}`}
    >
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[11px] transition-colors hover:bg-secondary/30"
        data-testid={`project-status-toggle-${statusGroup.statusValue}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-3 w-3 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        )}
        {/* v2.6.21 关键变更：状态 emoji 图标（用户自定义） + 状态色点 */}
        {statusGroup.statusIcon ? (
          <span
            className="text-sm leading-none"
            aria-hidden
            data-testid={`project-status-icon-${statusGroup.statusValue}`}
          >
            {statusGroup.statusIcon}
          </span>
        ) : (
          <span
            className="h-2 w-2 flex-shrink-0 rounded-full"
            style={{ backgroundColor: statusGroup.statusColor }}
            aria-hidden
          />
        )}
        {/* 状态色条（左侧 2px 竖线，标识状态色） */}
        <span
          className="h-3 w-[3px] flex-shrink-0 rounded-full"
          style={{ backgroundColor: statusGroup.statusColor }}
          aria-hidden
        />
        <span className="font-medium text-foreground">{statusGroup.statusLabel}</span>
        <span className="ml-auto rounded bg-secondary px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
          {count}
        </span>
      </button>
      {!isCollapsed && (
        <div className="space-y-1 px-2 pb-2 pt-1">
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
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** 收集年份组内的所有任务（兼容 statusGroups / tasks 两种结构） */
function collectAllTasks(yearGroup: YearGroup): Task[] {
  const out: Task[] = [];
  for (const w of yearGroup.weeks) {
    for (const p of w.projects) {
      out.push(...collectProjectTasks(p));
    }
  }
  return out;
}

function collectAllTasksWeek(weekGroup: WeekGroup): Task[] {
  const out: Task[] = [];
  for (const p of weekGroup.projects) {
    out.push(...collectProjectTasks(p));
  }
  return out;
}

function collectProjectTasks(p: ProjectGroup): Task[] {
  if (p.statusGroups.length > 0) {
    return p.statusGroups.flatMap((g) => g.tasks);
  }
  return p.tasks;
}
