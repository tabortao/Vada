/**
 * 任务折叠区（已完成 / 已取消）
 *
 * - 渲染在「活跃任务分组」之后，列表视图底部
 * - 标题显示「{label} (N)」+ 折叠 chevron
 * - 折叠状态写入 localStorage（key 因 variant 而异），跨刷新保持
 * - 已完成（done）：默认展开
 * - 已取消（cancelled）：默认折叠（v1.8.0）
 * - 每条任务复用 TaskItem：勾选 = 重新打开（reopen），仍支持编辑 / 删除 / 移动 / 详情
 */
import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, CheckCircle2, XCircle } from "lucide-react";
import { TaskItem } from "./TaskItem";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";

type Variant = "done" | "cancelled";

interface Props {
  tasks: Task[];
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, projectId: string | null) => void;
  onOpenDetail: (taskId: string) => void;
  projects: Project[];
  /** 折叠区类型：done=已完成 / cancelled=已取消。默认 done */
  variant?: Variant;
}

const STORAGE_KEYS: Record<Variant, string> = {
  done: "tasks.completedCollapsed",
  cancelled: "tasks.cancelledCollapsed",
};

const LABELS: Record<Variant, string> = {
  done: "已完成",
  cancelled: "已取消",
};

/**
 * 默认折叠（v2.38.1）：已完成 / 已取消列表默认收起，
 * 避免大量历史已完成任务淹没当前活跃任务与新建入口；展开后松弛可读。
 */
const DEFAULT_COLLAPSED: Record<Variant, boolean> = {
  done: true,
  cancelled: true,
};

/** 读取折叠偏好（SSR / 测试环境无 localStorage 时返回默认值） */
function readCollapsed(variant: Variant): boolean {
  if (typeof window === "undefined") return DEFAULT_COLLAPSED[variant];
  try {
    const v = window.localStorage.getItem(STORAGE_KEYS[variant]);
    return v === null ? DEFAULT_COLLAPSED[variant] : v === "1";
  } catch {
    return DEFAULT_COLLAPSED[variant];
  }
}

/** 写入折叠偏好（异常吞掉，避免隐私模式 / 配额满时炸） */
function writeCollapsed(variant: Variant, collapsed: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEYS[variant], collapsed ? "1" : "0");
  } catch {
    // ignore
  }
}

export function CompletedTaskSection({
  tasks,
  onComplete,
  onEdit,
  onDelete,
  onMove,
  onOpenDetail,
  projects,
  variant = "done",
}: Props) {
  const [collapsed, setCollapsed] = useState<boolean>(() => readCollapsed(variant));
  const label = LABELS[variant];
  const testId = variant === "cancelled" ? "cancelled-task-section" : "completed-task-section";
  const toggleTestId = variant === "cancelled" ? "cancelled-toggle" : "completed-toggle";
  const listTestId = variant === "cancelled" ? "cancelled-task-list" : "completed-task-list";

  // 同步到 localStorage
  useEffect(() => {
    writeCollapsed(variant, collapsed);
  }, [variant, collapsed]);

  return (
    <section
      className="mt-2 border-t border-border pt-3"
      data-testid={testId}
    >
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        aria-expanded={!collapsed}
        aria-controls={listTestId}
        className={cn(
          "flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-muted-foreground transition-colors",
          "hover:bg-secondary/40 hover:text-foreground",
        )}
        data-testid={toggleTestId}
      >
        {collapsed ? (
          <ChevronRight className="h-3.5 w-3.5" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" />
        )}
        {variant === "done" ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
        ) : (
          <XCircle className="h-3.5 w-3.5 text-destructive" />
        )}
        <span>{label}</span>
        <span className="text-[10px] tabular-nums">({tasks.length})</span>
        {collapsed && (
          <span className="ml-auto hidden text-[10px] font-normal text-muted-foreground/80 group-hover:block sm:block">
            点击展开查看
          </span>
        )}
      </button>

      {!collapsed && (
        <div
          id={listTestId}
          className="mt-1.5 space-y-1"
          data-testid={listTestId}
        >
          {tasks.map((t) => (
            <TaskItem
              key={t.id}
              task={t}
              projectName={
                t.project_id
                  ? projects.find((p) => p.id === t.project_id)?.name
                  : undefined
              }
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
    </section>
  );
}
