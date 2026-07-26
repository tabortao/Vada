/**
 * 垃圾桶视图（v2.18.0）
 *
 * 学习滴答清单"垃圾桶"页面：
 * - 按 `deleted_at` 倒序（最近删除的在最前）
 * - 顶部"清空垃圾桶"按钮（红色，需确认对话框，永久删除所有任务）
 * - 每行展示：标题 + 项目名 + 标签 + 删除时间 + 恢复 / 永久删除按钮
 *
 * 入口：Tasks.tsx 在 `view === "trash"` 时渲染。
 *
 * 数据：由父组件通过 `useTasks({ deleted: true })` 拉取，后端已过滤 `deleted_at IS NOT NULL`。
 *
 * 操作：
 * - `onRestore(task)` — 恢复单个任务（清空 deleted_at，回到原视图）
 * - `onPurge(task)` — 永久删除单个任务（不可恢复，需确认）
 * - `onPurgeAll()` — 清空垃圾桶（需确认）
 */
import { useMemo } from "react";
import { RotateCcw, Trash2, AlertTriangle } from "lucide-react";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";
import { TagBadgeList } from "./TagBadgeList";
import { formatDateTime } from "@/lib/format";
import { getProjectDisplayColor } from "@/lib/projectColors";

interface Props {
  tasks: Task[];
  projects: Project[];
  tags: Tag[];
  onRestore: (task: Task) => void;
  onPurge: (task: Task) => void;
  onPurgeAll: () => void;
}

export function TrashView({ tasks, projects, tags, onRestore, onPurge, onPurgeAll }: Props) {
  // 按 deleted_at 倒序（最近删除的在最前）
  const sorted = useMemo(() => {
    return [...tasks].sort((a, b) => {
      const ta = a.deleted_at ? new Date(a.deleted_at).getTime() : 0;
      const tb = b.deleted_at ? new Date(b.deleted_at).getTime() : 0;
      return tb - ta;
    });
  }, [tasks]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  if (tasks.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground" data-testid="trash-empty">
        垃圾桶是空的
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="trash-view">
      {/* 顶部：统计 + 清空按钮 */}
      <div
        className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2"
        data-testid="trash-summary"
      >
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Trash2 className="h-3.5 w-3.5" />
          <span>
            共 <span className="font-medium text-foreground tabular-nums">{tasks.length}</span> 个已删除任务
          </span>
        </span>
        <button
          type="button"
          onClick={onPurgeAll}
          className="flex items-center gap-1 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-1 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
          data-testid="trash-purge-all-btn"
        >
          <AlertTriangle className="h-3 w-3" />
          清空垃圾桶
        </button>
      </div>

      {/* 任务列表 */}
      <div className="space-y-1">
        {sorted.map((t) => {
          const proj = t.project_id ? projectMap.get(t.project_id) : null;
          const projColor = proj ? getProjectDisplayColor(proj) : "rgb(244, 238, 225)";
          const projName = proj?.name ?? "收件箱";
          return (
            <div
              key={t.id}
              className="group flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-secondary/50"
              data-testid={`trash-task-${t.id}`}
            >
              {/* 标题（删除线 + 灰显） */}
              <span
                className="flex-1 truncate text-foreground/60 line-through"
                title={t.title}
              >
                {t.title}
              </span>

              {/* 项目名 + 色点 */}
              <span className="flex flex-shrink-0 items-center gap-1 text-xs text-muted-foreground">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: projColor }}
                />
                {projName}
              </span>

              {/* 标签 */}
              <TagBadgeList tagIds={t.tag_ids} tags={tags} maxVisible={2} />

              {/* 删除时间 */}
              <span
                className="flex-shrink-0 text-[11px] tabular-nums text-muted-foreground"
                title="删除时间"
              >
                {formatDateTime(t.deleted_at)}
              </span>

              {/* 操作按钮（始终显示，垃圾桶是临时区，恢复/清除是主要操作） */}
              <div className="flex flex-shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onRestore(t)}
                  className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-emerald-500/10 hover:text-emerald-600"
                  title="恢复到原视图"
                  data-testid={`trash-restore-${t.id}`}
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onPurge(t)}
                  className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  title="永久删除（不可恢复）"
                  data-testid={`trash-purge-${t.id}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
