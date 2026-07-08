/**
 * 已完成任务折叠区
 *
 * - 渲染在「活跃任务分组」之后，列表视图底部
 * - 标题显示「已完成 (N)」+ 折叠 chevron
 * - 默认展开（state 初值 false）
 * - 折叠状态写入 localStorage（key: tasks.completedCollapsed），跨刷新保持
 * - 每条任务复用 TaskItem：勾选 = 重新打开（reopen），仍支持编辑 / 删除 / 移动 / 详情
 */
import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, CheckCircle2 } from "lucide-react";
import { TaskItem } from "./TaskItem";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { cn } from "@/lib/cn";

interface Props {
  tasks: Task[];
  onComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onMove: (task: Task, projectId: string | null) => void;
  onOpenDetail: (taskId: string) => void;
  projects: Project[];
}

const STORAGE_KEY = "tasks.completedCollapsed";

/** 读取折叠偏好（SSR / 测试环境无 localStorage 时返回 false = 默认展开） */
function readCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** 写入折叠偏好（异常吞掉，避免隐私模式 / 配额满时炸） */
function writeCollapsed(collapsed: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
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
}: Props) {
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);

  // 同步到 localStorage
  useEffect(() => {
    writeCollapsed(collapsed);
  }, [collapsed]);

  return (
    <section
      className="mt-2 border-t border-border pt-3"
      data-testid="completed-task-section"
    >
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        aria-expanded={!collapsed}
        aria-controls="completed-task-list"
        className={cn(
          "flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-medium text-muted-foreground transition-colors",
          "hover:bg-secondary/40 hover:text-foreground",
        )}
        data-testid="completed-toggle"
      >
        {collapsed ? (
          <ChevronRight className="h-3.5 w-3.5" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" />
        )}
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        <span>已完成</span>
        <span className="text-[10px] tabular-nums">({tasks.length})</span>
      </button>

      {!collapsed && (
        <div
          id="completed-task-list"
          className="mt-1.5 space-y-1"
          data-testid="completed-task-list"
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
