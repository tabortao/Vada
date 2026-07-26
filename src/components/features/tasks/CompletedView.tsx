/**
 * 已完成视图（v2.18.0 / v2.18.1）
 *
 * 学习滴答清单"已完成"页面：
 * - 按 `completed_at` 倒序（最近完成的在最前）
 * - v2.18.1：按"几月几日 星期几"分组（如 "7月25日 星期六"），不再用"今天/昨天/本周/更早"
 * - v2.18.1：项目名/收件箱显示在标签右侧（"标签A 标签B 收件箱"）
 * - v2.18.1：支持按日期（所有日期 / 本周 / 上周 / 本月 / 自定义）、项目、标签筛选
 * - hover 显示编辑 / 删除按钮
 *
 * 入口：Tasks.tsx 在 `view === "completed"` 时渲染。
 *
 * 数据：由父组件通过 `useTasks({ status: "done" })` 拉取，前端不再做 status 过滤。
 * 筛选采用前端过滤（已完成任务数量通常不多，无需重新拉取后端）。
 */
import { useMemo, useState } from "react";
import { Check, Pencil, Trash2, Calendar, Folder, Tag as TagIcon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import type { Tag } from "@/types/tag";
import { TagBadgeList } from "./TagBadgeList";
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

// =============================================================================
// 日期分组工具
// =============================================================================

const WEEKDAY_LABELS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

/**
 * 把 ISO-8601 时间转换为本地日期 key（YYYY-MM-DD）。
 * - 用本地时区（与显示一致），避免 UTC 偏差导致跨日分组错误
 * - 无 completed_at 或解析失败时返回 "no-date"（统一归到"无完成时间"组）
 */
function dateKeyOf(completedAt: string | null | undefined): string {
  if (!completedAt) return "no-date";
  const d = new Date(completedAt);
  if (isNaN(d.getTime())) return "no-date";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 把 ISO 日期 key (YYYY-MM-DD) 格式化为分组标题："M月D日 星期X"
 * - "no-date" → "无完成时间"
 * - 例： "2026-07-25" → "7月25日 星期六"
 */
function formatGroupLabel(isoDate: string): string {
  if (isoDate === "no-date") return "无完成时间";
  // 解析为本地日期（避免 UTC 偏差）
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return `${m}月${d}日 ${WEEKDAY_LABELS[date.getDay()]}`;
}

// =============================================================================
// 筛选器类型与工具
// =============================================================================

/** 日期范围预设 */
type DateRangeKey = "all" | "thisWeek" | "lastWeek" | "thisMonth" | "custom";

/** 筛选状态：日期范围 / 项目 / 标签 */
interface Filters {
  dateRange: DateRangeKey;
  /** 自定义起始日期（YYYY-MM-DD）；仅 dateRange === "custom" 时使用 */
  customFrom: string | null;
  /** 自定义结束日期（YYYY-MM-DD）；仅 dateRange === "custom" 时使用 */
  customTo: string | null;
  /** 项目筛选：`"all"` = 所有项目，`"inbox"` = project_id=null，UUID = 指定项目 */
  projectId: string;
  /** 标签筛选：`"all"` = 所有标签，UUID = 指定标签 */
  tagId: string;
}

const DEFAULT_FILTERS: Filters = {
  dateRange: "all",
  customFrom: null,
  customTo: null,
  projectId: "all",
  tagId: "all",
};

/** 计算本周一到本周日（本地时区，周一首日） */
function getThisWeekRange(now: Date): { start: Date; end: Date } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = today.getDay();
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(today);
  monday.setDate(today.getDate() + mondayOffset);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: monday, end: sunday };
}

/** 计算上周一到上周日 */
function getLastWeekRange(now: Date): { start: Date; end: Date } {
  const thisWeek = getThisWeekRange(now);
  const start = new Date(thisWeek.start);
  start.setDate(start.getDate() - 7);
  const end = new Date(thisWeek.end);
  end.setDate(end.getDate() - 7);
  return { start, end };
}

/** 计算本月 1 日到月末 */
function getThisMonthRange(now: Date): { start: Date; end: Date } {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

/** 把 YYYY-MM-DD 转为该日本地 00:00:00 */
function parseLocalDateStart(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/** 把 YYYY-MM-DD 转为该日本地 23:59:59.999 */
function parseLocalDateEnd(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999);
}

/** 应用日期范围筛选（按 completed_at） */
function filterByDateRange(tasks: Task[], f: Filters): Task[] {
  if (f.dateRange === "all") return tasks;
  const now = new Date();
  let start: Date | null = null;
  let end: Date | null = null;

  if (f.dateRange === "thisWeek") {
    const r = getThisWeekRange(now);
    start = r.start;
    end = new Date(r.end.getTime() + 86_399_999); // 含当日全天
  } else if (f.dateRange === "lastWeek") {
    const r = getLastWeekRange(now);
    start = r.start;
    end = new Date(r.end.getTime() + 86_399_999);
  } else if (f.dateRange === "thisMonth") {
    const r = getThisMonthRange(now);
    start = r.start;
    end = r.end;
  } else if (f.dateRange === "custom") {
    if (f.customFrom) start = parseLocalDateStart(f.customFrom);
    if (f.customTo) end = parseLocalDateEnd(f.customTo);
  }

  return tasks.filter((t) => {
    if (!t.completed_at) return false;
    const d = new Date(t.completed_at);
    if (isNaN(d.getTime())) return false;
    if (start && d.getTime() < start.getTime()) return false;
    if (end && d.getTime() > end.getTime()) return false;
    return true;
  });
}

/** 应用项目筛选 */
function filterByProject(tasks: Task[], f: Filters): Task[] {
  if (f.projectId === "all") return tasks;
  if (f.projectId === "inbox") return tasks.filter((t) => t.project_id == null);
  return tasks.filter((t) => t.project_id === f.projectId);
}

/** 应用标签筛选 */
function filterByTag(tasks: Task[], f: Filters): Task[] {
  if (f.tagId === "all") return tasks;
  return tasks.filter((t) => Array.isArray(t.tag_ids) && t.tag_ids.includes(f.tagId));
}

// =============================================================================
// 主组件
// =============================================================================

export function CompletedView({ tasks, projects, tags, onReopen, onEdit, onDelete }: Props) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  // 1) 应用筛选（前端过滤，不重新拉取）
  const filtered = useMemo(() => {
    let r = filterByDateRange(tasks, filters);
    r = filterByProject(r, filters);
    r = filterByTag(r, filters);
    return r;
  }, [tasks, filters]);

  // 2) 按 completed_at 倒序（最近完成的在最前；无 completed_at 排到最后）
  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const ta = a.completed_at ? new Date(a.completed_at).getTime() : 0;
      const tb = b.completed_at ? new Date(b.completed_at).getTime() : 0;
      return tb - ta;
    });
  }, [filtered]);

  // 3) 按日期分组（key = ISO 日期；label = "M月D日 星期X"）
  //    分组按日期倒序排列（最近日期在最前）
  const groups = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of sorted) {
      const k = dateKeyOf(t.completed_at);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(t);
    }
    // "no-date" 始终排到最后
    return Array.from(map.entries())
      .sort((a, b) => {
        if (a[0] === "no-date") return 1;
        if (b[0] === "no-date") return -1;
        return b[0].localeCompare(a[0]);
      })
      .map(([key, items]) => ({ key, label: formatGroupLabel(key), items }));
  }, [sorted]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const hasFilters =
    filters.dateRange !== "all" ||
    filters.projectId !== "all" ||
    filters.tagId !== "all";

  if (tasks.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground" data-testid="completed-empty">
        还没有已完成的任务
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="completed-view">
      {/* ===== 筛选条（v2.18.1 新增） ===== */}
      <div
        className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/20 px-3 py-2"
        data-testid="completed-filters"
      >
        {/* 日期范围筛选 */}
        <Select
          value={filters.dateRange}
          onValueChange={(v) => setFilters((f) => ({ ...f, dateRange: v as DateRangeKey }))}
        >
          <SelectTrigger className="h-8 w-[130px] text-xs" data-testid="filter-date-range">
            <Calendar className="mr-1.5 h-3 w-3" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">所有日期</SelectItem>
            <SelectItem value="thisWeek">本周</SelectItem>
            <SelectItem value="lastWeek">上周</SelectItem>
            <SelectItem value="thisMonth">本月</SelectItem>
            <SelectItem value="custom">自定义...</SelectItem>
          </SelectContent>
        </Select>

        {/* 自定义日期范围（仅 custom 模式显示） */}
        {filters.dateRange === "custom" && (
          <div className="flex items-center gap-1" data-testid="custom-date-range">
            <input
              type="date"
              value={filters.customFrom ?? ""}
              onChange={(e) =>
                setFilters((f) => ({ ...f, customFrom: e.target.value || null }))
              }
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              data-testid="filter-custom-from"
              aria-label="开始日期"
            />
            <span className="text-xs text-muted-foreground">至</span>
            <input
              type="date"
              value={filters.customTo ?? ""}
              onChange={(e) =>
                setFilters((f) => ({ ...f, customTo: e.target.value || null }))
              }
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              data-testid="filter-custom-to"
              aria-label="结束日期"
            />
          </div>
        )}

        {/* 项目筛选 */}
        <Select
          value={filters.projectId}
          onValueChange={(v) => setFilters((f) => ({ ...f, projectId: v }))}
        >
          <SelectTrigger className="h-8 w-[140px] text-xs" data-testid="filter-project">
            <Folder className="mr-1.5 h-3 w-3" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">所有项目</SelectItem>
            <SelectItem value="inbox">收件箱</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* 标签筛选 */}
        <Select
          value={filters.tagId}
          onValueChange={(v) => setFilters((f) => ({ ...f, tagId: v }))}
        >
          <SelectTrigger className="h-8 w-[130px] text-xs" data-testid="filter-tag">
            <TagIcon className="mr-1.5 h-3 w-3" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">所有标签</SelectItem>
            {tags.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* 重置按钮（仅有筛选条件时显示） */}
        {hasFilters && (
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className="flex h-8 items-center rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            data-testid="filter-reset"
          >
            重置
          </button>
        )}

        {/* 统计（右侧） */}
        <span
          className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"
          data-testid="completed-summary"
        >
          <Check className="h-3.5 w-3.5 text-emerald-500" />
          <span>
            共 <span className="font-medium text-foreground tabular-nums">{filtered.length}</span> 个
            {hasFilters && (
              <span className="text-muted-foreground"> / {tasks.length}</span>
            )}
          </span>
        </span>
      </div>

      {/* ===== 任务分组 ===== */}
      {filtered.length === 0 ? (
        <div
          className="py-8 text-center text-sm text-muted-foreground"
          data-testid="completed-filtered-empty"
        >
          没有符合筛选条件的任务
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.key} data-testid={`completed-group-${g.key}`}>
            <div
              className="sticky top-0 z-10 mb-2 border-b border-border bg-background/95 py-1.5 text-xs font-semibold tracking-wider text-muted-foreground backdrop-blur"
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

                    {/* v2.18.1：标签在前，项目名/收件箱在后（"标签A 标签B 收件箱"） */}
                    <TagBadgeList tagIds={t.tag_ids} tags={tags} maxVisible={2} />
                    <span className="flex flex-shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: projColor }}
                      />
                      {projName}
                    </span>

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
        ))
      )}
    </div>
  );
}
