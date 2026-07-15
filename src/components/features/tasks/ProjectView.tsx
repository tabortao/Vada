/**
 * ProjectView 组件（v2.1.0 新增）
 *
 * 任务台-项目 Tab 视图：按 年-周（第N周）-项目-任务 4 级层级展示。
 * 4 级全部可折叠（默认全部展开），用 localStorage 持久化。
 *
 * 数据源：
 * - tasks：任务列表
 * - projects：项目列表（用于解析 projectId → name）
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
import { ChevronDown, ChevronRight, Folder, FolderOpen, Inbox, CalendarDays } from "lucide-react";
import { TaskItem } from "./TaskItem";
import {
  groupTasksByWeekProject,
  projectNameMapFromList,
  type ProjectGroup,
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
  const tree = groupTasksByWeekProject(tasks, projectNameMap);

  // v2.6.20：从状态字典拉取"已完成" value 集合（kind=completed），
  // 替代硬编码 `t.status === "done"`，保证用户改状态后统计不漏数。
  const statusMap = useTaskStatusMap();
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
          key={yearGroup.year}
          yearGroup={yearGroup}
          projects={projects}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          onMove={onMove}
          onOpenDetail={onOpenDetail}
          isCollapsed={collapsedYears.has(`y-${yearGroup.year}`)}
          onToggle={() => setCollapsedYears((s) => toggleKey(s, `y-${yearGroup.year}`))}
          collapsedWeeks={collapsedWeeks}
          onToggleWeek={(k) => setCollapsedWeeks((s) => toggleKey(s, k))}
          collapsedProjects={collapsedProjects}
          onToggleProject={(k) => setCollapsedProjects((s) => toggleKey(s, k))}
          completedValues={completedValues}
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
  completedValues,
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
  /** v2.6.20：kind=completed 的 status value 集合（替代硬编码 "done"） */
  completedValues: Set<string>;
}) {
  // 任务统计
  const totalTasks = yearGroup.weeks.flatMap((w) => w.projects).flatMap((p) => p.tasks).length;
  const doneCount = yearGroup.weeks
    .flatMap((w) => w.projects)
    .flatMap((p) => p.tasks)
    .filter((t) => completedValues.has(t.status)).length;

  return (
    <div data-testid={`project-year-${yearGroup.year}`} className="space-y-2">
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-2 rounded-md border border-border bg-card/50 px-3 py-2 text-left transition-colors hover:bg-secondary/40"
        data-testid={`project-year-toggle-${yearGroup.year}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
        <span className="text-base font-semibold tabular-nums text-foreground">
          {yearGroup.year} 年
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
              key={`${yearGroup.year}-${week.week}`}
              weekGroup={week}
              year={yearGroup.year}
              projects={projects}
              onComplete={onComplete}
              onEdit={onEdit}
              onDelete={onDelete}
              onMove={onMove}
              onOpenDetail={onOpenDetail}
              isCollapsed={collapsedWeeks.has(`w-${yearGroup.year}-${week.week}`)}
              onToggle={() => onToggleWeek(`w-${yearGroup.year}-${week.week}`)}
              collapsedProjects={collapsedProjects}
              onToggleProject={onToggleProject}
              completedValues={completedValues}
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
  completedValues,
}: {
  weekGroup: WeekGroup;
  year: number;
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
  /** v2.6.20：kind=completed 的 status value 集合 */
  completedValues: Set<string>;
}) {
  const totalTasks = weekGroup.projects.flatMap((p) => p.tasks).length;
  const doneCount = weekGroup.projects
    .flatMap((p) => p.tasks)
    .filter((t) => completedValues.has(t.status)).length;

  return (
    <div data-testid={`project-week-${year}-${weekGroup.week}`}>
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm transition-colors hover:bg-secondary/30"
        data-testid={`project-week-toggle-${year}-${weekGroup.week}`}
      >
        {isCollapsed ? (
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        )}
        <CalendarDays className="h-3.5 w-3.5 text-primary" />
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
              key={`${year}-${weekGroup.week}-${pg.projectId}`}
              projectGroup={pg}
              year={year}
              week={weekGroup.week}
              projects={projects}
              onComplete={onComplete}
              onEdit={onEdit}
              onDelete={onDelete}
              onMove={onMove}
              onOpenDetail={onOpenDetail}
              isCollapsed={collapsedProjects.has(`p-${year}-${weekGroup.week}-${pg.projectId}`)}
              onToggle={() => onToggleProject(`p-${year}-${weekGroup.week}-${pg.projectId}`)}
              completedValues={completedValues}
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
}: {
  projectGroup: ProjectGroup;
  year: number;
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
}) {
  const isInbox = projectGroup.projectId === "_inbox";
  const Icon = isInbox ? Inbox : isCollapsed ? Folder : FolderOpen;
  const doneCount = projectGroup.tasks.filter((t) => completedValues.has(t.status)).length;
  const total = projectGroup.tasks.length;
  const doneRate = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div data-testid={`project-group-${year}-${week}-${projectGroup.projectId}`}>
      <button
        onClick={onToggle}
        className={cn(
          "flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-secondary/30",
          isCollapsed && "text-muted-foreground"
        )}
        data-testid={`project-group-toggle-${year}-${week}-${projectGroup.projectId}`}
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
        <div className="mt-1 space-y-1 pl-5" data-testid={`project-group-tasks-${year}-${week}-${projectGroup.projectId}`}>
          {projectGroup.tasks.map((t) => (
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
          ))}
        </div>
      )}
    </div>
  );
}
