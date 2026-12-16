/**
 * 工作台核心指标条（v2.37.0 工作台 UI 美化）
 *
 * 4 张紧凑横向状态卡（左文右视/右控），替代旧版高卡片：
 * 1. 进行中项目 — 右侧副状态微标签（含逾期 / 活跃推进中）
 * 2. 今日待办 — 右侧 SVG 迷你环形进度（跟随 --primary）
 * 3. 逾期任务 — >0 时整卡珊瑚红微光底色（destructive 低透明度）+「处理 →」
 * 4. 本周周报 — 右侧「去生成 / 查看」转化入口
 *
 * 颜色全部走主题语义 token（primary / destructive / muted / success），无硬编码。
 */
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CheckSquare,
  Folder,
  FileText,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";

interface Props {
  activeProjects: number;
  overdueTasks: number;
  todayTodo: number;
  todayDone: number;
  weeklyGenerated: boolean;
  weekKey: string;
  weekRange: string;
  reportTotal: number;
}

/** 迷你环形进度（SVG，颜色跟随用户主色 --primary） */
function MiniRing({ percent }: { percent: number }) {
  const r = 11;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, percent));
  const dash = (clamped / 100) * c;
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 30 30"
      className="-rotate-90"
      data-testid="stat-todo-ring"
      aria-label={`今日完成 ${clamped}%`}
    >
      <circle
        cx="15"
        cy="15"
        r={r}
        fill="none"
        strokeWidth="3"
        className="stroke-secondary"
      />
      <circle
        cx="15"
        cy="15"
        r={r}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${c - dash}`}
        className="stroke-primary transition-all duration-500"
      />
    </svg>
  );
}

function KpiCard({
  to,
  icon: Icon,
  label,
  value,
  sub,
  right,
  tone = "default",
  valueClassName,
  testId,
  dataAttr,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  tone?: "default" | "danger" | "highlight";
  valueClassName?: string;
  testId: string;
  dataAttr?: string;
}) {
  return (
    <Link
      to={to}
      data-testid={testId}
      {...(dataAttr ? { [dataAttr]: "true" } : {})}
      className={cn(
        "group flex min-w-0 items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-all hover:-translate-y-0.5 hover:shadow-sm",
        tone === "danger"
          ? "border-destructive/25 bg-destructive/[0.06] hover:border-destructive/40"
          : tone === "highlight"
            ? "border-primary/30 bg-primary/5 hover:border-primary/50"
            : "border-border/60 bg-card hover:border-primary/40",
      )}
    >
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
          tone === "danger"
            ? "bg-destructive/10 text-destructive"
            : "bg-secondary/60 text-primary",
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] leading-tight text-muted-foreground">{label}</div>
        <div className="mt-0.5 flex items-baseline gap-1.5">
          <span
            className={cn(
              "text-xl font-semibold leading-none tabular-nums",
              valueClassName,
            )}
          >
            {value}
          </span>
          {sub && (
            <span className="truncate text-[10px] text-muted-foreground">{sub}</span>
          )}
        </div>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </Link>
  );
}

export function DashboardKpiStrip({
  activeProjects,
  overdueTasks,
  todayTodo,
  todayDone,
  weeklyGenerated,
  weekKey,
  weekRange,
  reportTotal,
}: Props) {
  const totalToday = todayTodo + todayDone;
  const donePercent = totalToday > 0 ? Math.round((todayDone / totalToday) * 100) : 0;

  return (
    <div
      className="grid grid-cols-2 gap-2.5 md:grid-cols-4"
      data-testid="dashboard-stats"
    >
      <KpiCard
        to="/projects"
        icon={Folder}
        label="进行中项目"
        value={activeProjects}
        testId="stat-projects"
        valueClassName="text-foreground"
        right={
          overdueTasks > 0 ? (
            <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] tabular-nums text-destructive">
              含 {overdueTasks} 个逾期
            </span>
          ) : (
            <span className="rounded-full bg-secondary/70 px-2 py-0.5 text-[10px] text-muted-foreground">
              活跃推进中
            </span>
          )
        }
      />

      <KpiCard
        to="/tasks"
        icon={CheckSquare}
        label="今日待办"
        value={todayTodo}
        sub={`已完成 ${todayDone}`}
        testId="stat-todo"
        valueClassName="text-primary"
        right={<MiniRing percent={donePercent} />}
      />

      <KpiCard
        to="/tasks"
        icon={AlertCircle}
        label="逾期任务"
        value={overdueTasks}
        sub={overdueTasks > 0 ? "需尽快处理" : "全部按时"}
        testId="stat-overdue"
        tone={overdueTasks > 0 ? "danger" : "default"}
        valueClassName={
          overdueTasks > 0 ? "text-destructive" : "text-muted-foreground"
        }
        right={
          <span
            className={cn(
              "text-[10px] transition-opacity",
              overdueTasks > 0 ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {overdueTasks > 0 ? "处理 →" : "—"}
          </span>
        }
      />

      <KpiCard
        to="/reports"
        icon={FileText}
        label="本周周报"
        value={weeklyGenerated ? "已生成" : "未生成"}
        sub={
          weeklyGenerated
            ? weekRange
            : `${weekKey} · 共 ${reportTotal} 份`
        }
        testId="stat-weekly-report"
        tone={weeklyGenerated ? "highlight" : "default"}
        valueClassName={weeklyGenerated ? "text-primary text-base" : "text-foreground text-base"}
        right={
          <span
            data-testid="stat-weekly-action"
            className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary transition-colors group-hover:bg-primary/20"
          >
            {weeklyGenerated ? "查看" : "去生成"}
          </span>
        }
      />
    </div>
  );
}
