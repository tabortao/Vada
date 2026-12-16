/**
 * 工作台页面（v2.37.0 非对称 Bento 布局重构）
 *
 * 布局（桌面端）：
 * ```
 * ┌ TopBar：问候 · 工作台 | 日期 · 周次          搜索 / + 新建任务 ┐
 * ├─ KPI Strip：进行中项目 │ 今日待办 │ 逾期任务 │ 本周周报 ──────┤
 * ├─ 左主栏 7/12：今日待办（快捷录入 + 任务分层 + 悬浮微操作）    │
 * │  右辅栏 5/12：项目总览（无盒中盒 + 智能排序）                  │
 * │                 云朵猫补水站（紧凑双区 + 7 天柱状图 Tooltip）  │
 * └──────────────────────────────────────────────────────────────┘
 * ```
 * - 单屏可视：lg 及以上整页不滚动，卡片内部局部滚动
 * - 响应式：窄屏 KPI 2×2、主体垂直单栏堆叠
 * - 多主题兼容：仅使用语义 CSS 变量（primary/destructive/success/muted 等）
 */
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Plus, Search } from "lucide-react";

import { useDashboard } from "@/hooks/useDashboard";
import { useReportList, useReportStats } from "@/hooks/useReports";
import { useUIStore } from "@/stores/ui";
import { TopBar } from "@/components/layout/TopBar";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DashboardKpiStrip } from "@/components/features/dashboard/DashboardKpiStrip";
import { DashboardTodoCard } from "@/components/features/dashboard/DashboardTodoCard";
import { DashboardProjectsCard } from "@/components/features/dashboard/DashboardProjectsCard";
import { WaterStationCard } from "@/components/features/water-reminder/WaterStationCard";
import { reportPeriodRange, weeklyPeriodKey } from "@/lib/report";
import type { Report } from "@/types/report";

/** 根据当前小时返回时段问候语 */
function greetingForHour(hour: number): string {
  if (hour < 6) return "夜深了";
  if (hour < 12) return "早安";
  if (hour < 18) return "下午好";
  return "晚上好";
}

export function Dashboard() {
  const { data, isLoading, error } = useDashboard();
  const openGlobalSearch = useUIStore((s) => s.openGlobalSearch);

  const now = new Date();
  const today = now.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });
  const greeting = greetingForHour(now.getHours());

  // 本周周期范围（用于 KPI 卡片显示）
  const weekRange = useMemo(() => reportPeriodRange("weekly"), []);
  const weekKey = useMemo(() => weeklyPeriodKey(new Date()), []);
  // 取最新一份周报（按 generated_at 倒序的前 1 条）
  const { data: weeklyReports = [] } = useReportList({
    report_type: "weekly",
    limit: 1,
  });
  const { data: reportStats } = useReportStats();
  const latestWeekly: Report | undefined = weeklyReports[0];
  // 状态：当前周已生成 / 未生成
  const weekHasCurrent =
    latestWeekly?.period_start === weekRange.start &&
    latestWeekly?.period_end === weekRange.end;

  return (
    <>
      <TopBar
        title={`${greeting} · 工作台`}
        subtitle={`${today} · ${weekKey}`}
        right={
          <>
            <button
              type="button"
              onClick={openGlobalSearch}
              data-testid="dashboard-search-trigger"
              className="flex h-7 items-center gap-1.5 rounded-md border border-border/60 bg-secondary/30 px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-secondary/60 hover:text-foreground"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">搜索任务或项目…</span>
              <kbd className="ml-1 hidden rounded border border-border bg-card px-1 py-0.5 text-[9px] text-muted-foreground sm:inline">
                Ctrl K
              </kbd>
            </button>
            <Button
              asChild
              size="sm"
              className="h-7 rounded-full px-3 text-[11px]"
            >
              <Link to="/tasks" data-testid="dashboard-new-task">
                <Plus className="h-3 w-3" />
                新建任务
              </Link>
            </Button>
          </>
        }
      />

      {/* 错误状态 — 防止查询失败时页面静默空白 */}
      {error ? (
        <div
          className="flex flex-1 items-center justify-center"
          data-testid="dashboard-error"
        >
          <div className="text-center">
            <div className="text-sm font-medium text-destructive">
              工作台加载失败
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {(error as Error)?.message ?? "请检查数据库连接后重试"}
            </div>
          </div>
        </div>
      ) : (
        <TooltipProvider delayDuration={200}>
          <div
            className="mx-auto flex w-full max-w-[1440px] min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 lg:overflow-hidden"
            data-testid="dashboard-root"
          >
            {/* 1. 紧凑 KPI 指标条 */}
            <DashboardKpiStrip
              activeProjects={data?.active_projects ?? 0}
              overdueTasks={data?.overdue_tasks ?? 0}
              todayTodo={data?.today_todo ?? 0}
              todayDone={data?.today_done ?? 0}
              weeklyGenerated={weekHasCurrent}
              weekKey={weekKey}
              weekRange={`${weekRange.start} ~ ${weekRange.end}`}
              reportTotal={reportStats?.total ?? 0}
            />

            {/* 2. 主体非对称双栏（左 7/12 今日待办，右 5/12 项目总览 + 补水站） */}
            <div
              className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12"
              data-testid="dashboard-middle"
            >
              <div className="flex min-h-[260px] min-w-0 flex-col lg:col-span-7 lg:min-h-0">
                <DashboardTodoCard
                  todos={data?.today_todo_list ?? []}
                  todayDone={data?.today_done ?? 0}
                  isLoading={isLoading}
                />
              </div>

              <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:col-span-5">
                <div className="flex min-h-[220px] flex-1 flex-col lg:min-h-0">
                  <DashboardProjectsCard
                    projects={data?.project_summaries ?? []}
                    isLoading={isLoading}
                  />
                </div>
                <div className="shrink-0" data-testid="dashboard-water">
                  <WaterStationCard />
                </div>
              </div>
            </div>
          </div>
        </TooltipProvider>
      )}
    </>
  );
}
