﻿﻿/**
 * TimelineTaskInfo 时间轴左侧固定任务信息列（v2.30.7）
 *
 * 职责：状态圆点（点击完成 / 取消完成）+ 标题（点击打开详情）+ 所属项目 + 标签。
 *
 * 从 `TimelineRow.tsx` 拆出（CLAUDE.md 原则 4：单文件 ≤ 500 行）：
 * v2.30.7 为时间轴接入右键菜单后原文件超过 500 行，把纯展示的左侧列独立成文件。
 *
 * 为什么不再显示「开始 / 结束 / 完成」时间：
 * 右侧甘特任务条本身就是起止时间的可视化，重复的纯文本时间只会挤占 248px 的左列宽度。
 * 为什么不再显示「P0~P3」优先级：右侧任务条的**进度颜色已经代表优先级**（v2.30.7 二次迭代）。
 */
import { CheckCircle2, Circle } from "lucide-react";
import type { Task } from "@/types/task";
import type { Tag } from "@/types/tag";
import type { Project } from "@/types/project";
import type { TaskStatus } from "@/types/taskStatus";
import { TagBadgeList } from "@/components/features/tasks/TagBadgeList";
import { cn } from "@/lib/cn";
import { resolveStatusDisplay } from "@/lib/statusDisplay";
import { resolveProjectColor, INBOX_COLOR } from "@/lib/projectColors";
import { TIMELINE_LEFT_WIDTH, getTaskKind } from "@/lib/timeline";

interface Props {
  task: Task;
  tags: Tag[];
  /** 全部项目：用于解析任务所属项目名与色点 */
  projects: Project[];
  statusMap: Map<string, TaskStatus>;
  onOpenDetail: (taskId: string) => void;
  /** 点击状态圆点：完成 / 取消完成 */
  onComplete?: (task: Task) => void;
}

/**
 * 任务下方附加信息：所属项目（色点 + 项目名）。
 *
 * 项目名来源与列表视图 `TaskItem` 一致：有 project_id 取项目名，否则显示「收件箱」。
 * 优先级不再以文本展示（右侧任务条颜色已表达优先级）。
 */
function TimelineTaskMeta({ task, projects }: { task: Task; projects: Project[] }) {
  const project = task.project_id ? projects.find((p) => p.id === task.project_id) : null;
  const projectName = task.project_id ? project?.name : "收件箱";
  const projectColor = project?.color
    ? resolveProjectColor(project.color)
    : task.inbox
    ? INBOX_COLOR
    : "#5B5BD6";
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
      {projectName && (
        <span
          className="flex min-w-0 items-center gap-1"
          data-testid={`timeline-project-${task.id}`}
          title={projectName}
        >
          <span
            className="h-1.5 w-1.5 flex-shrink-0 rounded-full"
            style={{ background: projectColor }}
            data-testid="timeline-project-dot"
          />
          <span className="truncate">{projectName}</span>
        </span>
      )}
    </div>
  );
}

/** 左侧固定任务信息列（横向滚动时 sticky 在左侧） */
export function TimelineTaskInfo({ task, tags, projects, statusMap, onOpenDetail, onComplete }: Props) {
  const kind = getTaskKind(task, statusMap);
  const disp = resolveStatusDisplay(task.status, statusMap);

  return (
    <div
      className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-border bg-background px-3"
      style={{ width: TIMELINE_LEFT_WIDTH }}
    >
      <button
        type="button"
        aria-label={kind === "completed" ? "标记未完成" : "标记完成"}
        data-testid={`timeline-toggle-${task.id}`}
        onClick={(e) => {
          e.stopPropagation();
          onComplete?.(task);
        }}
        className="shrink-0 rounded-full p-0.5 transition-colors hover:bg-secondary"
        style={{ color: disp.color }}
      >
        {kind === "completed" ? (
          <CheckCircle2 className="h-4 w-4" />
        ) : (
          <Circle className="h-4 w-4" />
        )}
      </button>

      <div
        className="min-w-0 flex-1 cursor-pointer"
        onClick={() => onOpenDetail(task.id)}
        data-testid={`timeline-info-${task.id}`}
      >
        <div
          className={cn(
            "truncate text-sm font-medium",
            (kind === "completed" || kind === "cancelled") &&
              "text-muted-foreground line-through",
          )}
          title={task.title}
        >
          {task.title}
        </div>
        <TimelineTaskMeta task={task} projects={projects} />
        {task.tag_ids.length > 0 && (
          <TagBadgeList tagIds={task.tag_ids} tags={tags} maxVisible={2} className="mt-1" />
        )}
      </div>
    </div>
  );
}
