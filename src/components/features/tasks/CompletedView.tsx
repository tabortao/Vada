/**
 * 已完成视图（v2.18.0）
 *
 * 学习滴答清单"已完成"页面：
 * - 按 `completed_at` 倒序（最近完成的在最前）
 * - 按日期分组：今天 / 昨天 / 本周 / 更早
 * - 每行展示：勾选框（已勾选，点击 = 重开） + 标题 + 项目名 + 标签 + 完成时间
 * - hover 显示编辑 / 删除按钮
 *
 * 入口：Tasks.tsx 在 `view === "completed"` 时渲染（替换默认的分组列表 + 已完成折叠区）。
 *
 * 数据：由父组件通过 `useTasks({ status: "done" })` 拉取，前端不再做 status 过滤。
 */
import { useMemo } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";
import { TagBadgeList } from "./TagBadgeList";
import { cn } from "@/lib/cn";
import { getProjectDisplayColor } from "@/lib/projectColors";
import { formatDateTime } from "@/lib/format";

interface Props {
  tasks: Task[];
  projects: Project[];
  tags: Tag[];
  onReopen: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

/** 日期分组 key（按完成时间归类） */
type GroupKey = "today" | "yesterday" | "thisWeek" | "earlier";

const GROUP_LABELS: Record<GroupKey, string> = {
  today: "今天",
  yesterday: "昨天",
  thisWeek: "本周",
  earlier: "更早",
};

/** 计算单个任务的日期分组 key */
function classifyGroup(completedAt: string | null): GroupKey {
  if (!completedAt) return "earlier";
  const d = new Date(completedAt);
  if (isNaN(d.getTime())) return "earlier";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86400_000);
  // 本周（周一为首日）
  const dow = now.getDay();
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(today);
  monday.setDate(today.getDate() + mondayOffset);

  if (d.getTime() >= today.getTime()) return "today";
  if (d.getTime() >= yesterday.getTime()) return "yesterday";
  if (d.getTime() >= monday.getTime()) return "thisWeek";
  return "earlier";
}

export function CompletedView({ tasks, projects, tags, onReopen, onEdit, onDelete }: Props) {
  // 1) 按 completed_at 倒序（最近完成的在最前）
  //    无 completed_at 的排到最后（理论上 done 任务都有，但防御性处理）
  const sorted = useMemo(() => {
    return [...tasks].sort((a, b) => {
      const ta = a.completed_at ? new Date(a.completed_at).getTime() : 0;
      const tb = b.completed_at ? new Date(b.completed_at).getTime() : 0;
      return tb - ta;
    });
  }, [tasks]);

  // 2) 按日期分组（保持组内倒序）
  const groups = useMemo(() => {
    const map = new Map<GroupKey, Task[]>();
    for (const t of sorted) {
      const k = classifyGroup(t.completed_at);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(t);
    }
    // 按固定顺序输出：今天 → 昨天 → 本周 → 更早
    const order: GroupKey[] = ["today", "yesterday", "thisWeek", "earlier"];
    return order
      .filter((k) => map.has(k) && map.get(k)!.length > 0)
      .map((k) => ({ key: k, label: GROUP_LABELS[k], items: map.get(k)! }));
  }, [sorted]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  if (tasks.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground" data-testid="completed-empty">
        还没有已完成的任务
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="completed-view">
      <div
        className="flex items-center gap-2 text-xs text-muted-foreground"
        data-testid="completed-summary"
      >
        <Check className="h-3.5 w-3.5 text-emerald-500" />
        <span>
          共 <span className="font-medium text-foreground tabular-nums">{tasks.length}</span> 个已完成任务
        </span>
      </div>

      {groups.map((g) => (
        <section key={g.key} data-testid={`completed-group-${g.key}`}>
          <div
            className="sticky top-0 z-10 mb-2 border-b border-border bg-background/95 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur"
            data-testid={`completed-group-label-${g.key}`}
          >
            {g.label}
            <span className="ml-2 tabular-nums">({g.items.length})</span>
          </div>
          <div className="space-y-1">
            {g.items.map((t) => {
              const proj = t.project_id ? projectMap.get(t.project_id) : null;
              const projColor = proj ? getProjectDisplayColor(proj) : "rgb(244, 238, 225)";
              const projName = proj?.name ?? "收件箱";
              return (
                <div
                  key={t.id}
                  className="group flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-secondary/50"
                  data-testid={`completed-task-${t.id}`}
                >
                  {/* 勾选框（已勾选，点击 = 重开任务） */}
                  <button
                    type="button"
                    onClick={() => onReopen(t)}
                    className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border border-emerald-500 bg-emerald-500 text-white transition-colors hover:bg-emerald-600"
                    title="重新打开"
                    data-testid={`completed-reopen-${t.id}`}
                  >
                    <Check className="h-3 w-3" />
                  </button>

                  {/* 标题（删除线表示已完成） */}
                  <span
                    className="flex-1 truncate text-foreground/70 line-through"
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

                  {/* 完成时间 */}
                  <span
                    className="flex-shrink-0 text-[11px] tabular-nums text-muted-foreground"
                    title="完成时间"
                  >
                    {formatDateTime(t.completed_at)}
                  </span>

                  {/* hover 操作按钮 */}
                  <div className="flex flex-shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => onEdit(t)}
                      className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
                      title="编辑"
                      data-testid={`completed-edit-${t.id}`}
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(t)}
                      className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="移到垃圾桶"
                      data-testid={`completed-delete-${t.id}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
