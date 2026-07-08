import { Activity, Zap, TrendingUp, CalendarCheck } from "lucide-react";
import { useFocusStats } from "@/hooks/useFocus";
import type { FocusStats } from "@/types/focus";
import { cn } from "@/lib/cn";

interface Props {
  className?: string;
}

function fmtShort(min: number): string {
  if (min <= 0) return "0m";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return "" + m + "m";
  if (m === 0) return "" + h + "h";
  return "" + h + "h" + m + "m";
}

function fmtLong(min: number): string {
  if (min <= 0) return "0 分钟";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return m + " 分钟";
  if (m === 0) return h + " 小时";
  return h + " 小时 " + m + " 分钟";
}

export function FocusStatsCard({ className }: Props) {
  const { data: stats } = useFocusStats();
  const s: FocusStats = stats ?? {
    today_total_min: 0,
    today_session_count: 0,
    week_total_min: 0,
    week_session_count: 0,
    current_session: null,
  };

  const hasCurrent = s.current_session !== null;
  const todayMin = Number(s.today_total_min) || 0;
  const weekMin = Number(s.week_total_min) || 0;

  return (
    <div className={cn("rounded-xl border border-border bg-card p-3", className)} data-testid="focus-stats-card">
      <div className="mb-3 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Activity className="h-3.5 w-3.5" />
          专注统计
        </span>
        {hasCurrent && (
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </span>
            进行中
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <StatCell
          icon={<SunIcon className="h-4 w-4" />}
          value={fmtShort(todayMin)}
          sub="今日"
          color="text-amber-600"
          bg="bg-amber-500/8"
          dataTestidMin="today-min"
          dataTestidCount="today-count"
          count={s.today_session_count}
        />
        <StatCell
          icon={<CalendarCheck className="h-4 w-4" />}
          value={fmtShort(weekMin)}
          sub="本周"
          color="text-sky-600"
          bg="bg-sky-500/8"
          dataTestidMin="week-min"
          dataTestidCount="week-count"
          count={s.week_session_count}
        />
        <StatCell
          icon={<Zap className="h-4 w-4" />}
          value={"" + s.today_session_count}
          sub="今日次数"
          color="text-violet-600"
          bg="bg-violet-500/8"
          dataTestidMin="today-cnt"
          hideCount
        />
        <StatCell
          icon={<TrendingUp className="h-4 w-4" />}
          value={"" + s.week_session_count}
          sub="本周次数"
          color="text-emerald-600"
          bg="bg-emerald-500/8"
          dataTestidMin="week-cnt"
          hideCount
        />
      </div>

      {(todayMin > 0 || weekMin > 0) && (
        <p className="mt-2 border-t border-border pt-2 text-[10px] leading-relaxed text-muted-foreground">
          专注的净时长（已扣除暫停）{todayMin > 0 ? "，今日累計 " + fmtLong(todayMin) : ""}
        </p>
      )}
    </div>
  );
}

function StatCell({
  icon,
  value,
  sub,
  color,
  bg,
  dataTestidMin,
  dataTestidCount,
  count,
  hideCount,
}: {
  icon: React.ReactNode;
  value: string;
  sub: string;
  color: string;
  bg: string;
  dataTestidMin?: string;
  dataTestidCount?: string;
  count?: number;
  hideCount?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-1 rounded-lg px-2.5 py-2", bg)}>
      <span className={cn("flex items-center justify-center rounded-md", color)} aria-hidden>
        {icon}
      </span>
      <span className="text-lg font-semibold tabular-nums leading-none text-foreground" data-testid={dataTestidMin}>
        {value}
      </span>
      <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
        {sub}
        {!hideCount && dataTestidCount && count !== undefined && (
          <span data-testid={dataTestidCount} className="tabular-nums">
            {" · " + count + "次"}
          </span>
        )}
      </span>
    </div>
  );
}

function SunIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}
