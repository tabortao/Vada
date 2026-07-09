/**
 * CalendarView 组件
 *
 * 任务月历视图：按日期落在月历的对应日期格。
 * 日期选取优先级：due_date（截止日期）→ created_at（创建日期）。
 * 即没有设置截止日期的任务会显示在创建日期当天，便于在日历上看到所有任务。
 * 每格最多展示 3 个任务标题，更多以 "+N" 提示。
 * 提供上一月 / 下一月按钮切换月份。
 *
 * v1.9.0：新增 projects prop，按项目颜色渲染任务标签左边框（区分不同项目）。
 */
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Task } from "@/types/task";
import type { Project } from "@/types/project";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { getProjectDisplayColor } from "@/lib/projectColors";

interface Props {
  tasks: Task[];
  /** 项目列表（v1.9.0：用于按项目颜色渲染任务标签） */
  projects?: Project[];
  initialDate?: Date;
  onEdit?: (taskId: string) => void;
  onOpenDetail?: (taskId: string) => void;
}

const WEEKDAY_LABELS = ["一", "二", "三", "四", "五", "六", "日"];
const MAX_TASKS_PER_CELL = 3;

/**
 * 任务日期 → YYYY-MM-DD（按本地时区，避免 ISO UTC 跨日）
 *
 * 选取规则：优先使用 due_date；若无 due_date 则用 created_at 兜底，
 * 保证无截止日期的任务仍能在日历上显示（落在创建日期当天）。
 */
function taskDayKey(t: Task): string | null {
  const iso = t.due_date ?? t.created_at;
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

interface Cell {
  date: Date;
  key: string;
  inMonth: boolean;
  isToday: boolean;
  tasks: Task[];
}

/** 生成当前月份的月历 6x7 = 42 格（含上月 / 下月填充） */
function buildMonthGrid(year: number, monthIdx: number, tasks: Task[]): Cell[] {
  const first = new Date(year, monthIdx, 1);
  // 本月第一天是周几（0=Sun, 1=Mon, ...）；我们用周一为一周第一天
  const firstDow = first.getDay(); // 0..6
  const offset = firstDow === 0 ? -6 : 1 - firstDow;
  const start = new Date(year, monthIdx, 1 + offset);
  const todayKey = taskDayKey({
    id: "",
    project_id: null,
    title: "",
    description: null,
    priority: 2,
    status: "todo",
    due_date: new Date().toISOString(),
    started_at: null,
    completed_at: null,
    estimated_minutes: null,
    actual_minutes: 0,
    is_favorite: false,
    inbox: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    tag_ids: [],
  });

  // 按 dayKey 桶
  const bucket = new Map<string, Task[]>();
  for (const t of tasks) {
    const k = taskDayKey(t);
    if (!k) continue;
    if (!bucket.has(k)) bucket.set(k, []);
    bucket.get(k)!.push(t);
  }

  const cells: Cell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const key = `${y}-${m}-${day}`;
    cells.push({
      date: d,
      key,
      inMonth: d.getMonth() === monthIdx,
      isToday: key === todayKey,
      tasks: bucket.get(key) ?? [],
    });
  }
  return cells;
}

export function CalendarView({ tasks, projects, initialDate, onEdit, onOpenDetail }: Props) {
  const [cursor, setCursor] = useState<Date>(
    initialDate ?? new Date()
  );
  const cells = useMemo(
    () => buildMonthGrid(cursor.getFullYear(), cursor.getMonth(), tasks),
    [cursor, tasks]
  );

  // v1.9.0：项目 ID → 颜色映射（含未设置颜色时的兜底哈希色）
  const projectColorMap = useMemo(() => {
    const m = new Map<string, string>();
    if (projects) {
      for (const p of projects) {
        m.set(p.id, getProjectDisplayColor(p));
      }
    }
    return m;
  }, [projects]);

  const monthLabel = `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月`;

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{monthLabel}</h2>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))
            }
            aria-label="上一月"
          >
            <ChevronLeft className="h-3 w-3" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCursor(new Date())}
          >
            今天
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))
            }
            aria-label="下一月"
          >
            <ChevronRight className="h-3 w-3" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-border text-center text-xs text-muted-foreground">
        {WEEKDAY_LABELS.map((w) => (
          <div key={w} className="py-1.5">
            {w}
          </div>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-7 grid-rows-6 gap-px overflow-hidden rounded border border-border bg-border">
        {cells.map((c) => (
          <CalendarCell
            key={c.key}
            cell={c}
            onEdit={onEdit}
            onOpenDetail={onOpenDetail}
            projectColorMap={projectColorMap}
          />
        ))}
      </div>
    </div>
  );
}

interface CellProps {
  cell: Cell;
  onEdit?: (taskId: string) => void;
  onOpenDetail?: (taskId: string) => void;
  /** v1.9.0：项目 ID → 颜色 hex 映射 */
  projectColorMap: Map<string, string>;
}

function CalendarCell({ cell, onEdit, onOpenDetail, projectColorMap }: CellProps) {
  const shown = cell.tasks.slice(0, MAX_TASKS_PER_CELL);
  const more = cell.tasks.length - shown.length;
  return (
    <div
      data-testid={`cal-day-${cell.key}`}
      className={cn(
        "flex min-h-[80px] flex-col gap-0.5 bg-background p-1 text-xs",
        !cell.inMonth && "bg-muted/30 text-muted-foreground"
      )}
    >
      <div className={cn("text-right", cell.isToday && "font-semibold text-primary")}>
        {cell.date.getDate()}
      </div>
      <div className="flex flex-col gap-0.5 overflow-hidden">
        {shown.map((t) => {
          const color = t.project_id ? projectColorMap.get(t.project_id) : undefined;
          return (
            <button
              key={t.id}
              onClick={() => (onOpenDetail ?? onEdit)?.(t.id)}
              className={cn(
                "cursor-pointer truncate rounded px-1 text-left text-[11px] hover:bg-secondary",
                t.status === "done" && "line-through text-muted-foreground"
              )}
              style={color ? { borderLeft: `3px solid ${color}`, paddingLeft: "4px" } : undefined}
              title={`${t.title}${t.project_id ? ` · ${projectColorMap.has(t.project_id) ? "" : ""}` : ""}`}
              data-testid={`cal-task-${t.id}`}
            >
              {t.title}
            </button>
          );
        })}
        {more > 0 && (
          <div className="text-[10px] text-muted-foreground">+{more}</div>
        )}
      </div>
    </div>
  );
}
