import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Folder,
  CheckSquare,
  AlertCircle,
  FileText,
  Plus,
  ArrowRight,
  ChevronRight,
  Check,
  FolderKanban,
  ListTodo,
} from "lucide-react";

import { useDashboard } from "@/hooks/useDashboard";
import { useCompleteTask } from "@/hooks/useTasks";
import { useReportList, useReportStats } from "@/hooks/useReports";
import { useTaxonomyStore } from "@/stores/taxonomy";
import { TopBar } from "@/components/layout/TopBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WaterStationCard } from "@/components/features/water-reminder/WaterStationCard";
import {
  formatDate,
  isOverdue,
  PRIORITY_COLORS,
} from "@/lib/format";
import { reportPeriodRange, weeklyPeriodKey } from "@/lib/report";
import type { Report } from "@/types/report";

/**
 * 工作台页面（v2.6.19 全面重构）
 *
 * **核心设计原则**：
 * 1. **单屏可视**：整页不滚动——用 `flex min-h-0 flex-1` 链路撑满剩余高度
 *    （移除 v2.6.18 及之前的 ScrollArea）。
 * 2. **区域可点击跳转**：4 个 StatCard 全部用 Link 包裹——「进行中项目」→ /projects、
 *    「今日待办 / 逾期任务」→ /tasks、「本周周报」→ /reports。
 * 3. **本周周报对接报告中心**：从 `useReportList({ report_type: "weekly", limit: 1 })` 拉最新
 *    一份周报，StatCard 内显示「已生成 / 周期范围 / 状态」；没有则显示「未生成，点击生成」。
 * 4. **云朵猫补水站**：工作台底部展示今日饮水量 / 每日目标进度、杯数与最近
 *    7 天柱状图，并支持「喝一杯」快捷记录（数据来自持久化的 `water_logs`）。
 * 5. **移除冗余区**：取消 v2.6.18 及之前的「本周周报」+「最近动态」2 个大卡片
 *    （周报信息已并入 StatCard；最近动态价值低且占用空间）。
 * 6. **项目总览紧凑化**：去掉每项的描述行，结构改为「项目名 · 阶段 · 完成数/总数 + 进度条」一行。
 *
 * **布局**：
 * ```
 * ┌─ TopBar 48px ────────────────────────────────┐
 * │ 工作台 | 2026年7月15日 周三                    │
 * ├─ flex flex-1 flex-col ───────────────────────┤
 * │ ┌ 4 StatCard (固定高 ~90px) ─────────────┐ │
 * │ │ 进行中项目 │ 今日待办 │ 逾期任务 │ 本周周报│ │
 * │ └────────────────────────────────────────┘ │
 * │ ┌─ grid flex-1 grid-cols-2 (中部 自适应) ──┐│
 * │ │ 项目总览              │ 今日待办         ││
 * │ │  - 3 项目             │ - 5 任务         ││
 * │ └──────────────────────────────────────────┘│
 * │ ┌─ WaterStationCard 补水站 (今日进度 + 近 7 天) ─┐│
 * │ │ 1250ml / 2000ml | 柱状图  | 喝一杯 250ml   ││
 * │ └──────────────────────────────────────────┘│
 * └──────────────────────────────────────────────┘
 * ```
 */
export function Dashboard() {
  const { data, isLoading, error } = useDashboard();
  // v2.23.0：今日待办复选框 — 点击完成任务
  const completeTask = useCompleteTask();
  // v2.3.0：阶段字典（项目总览显示用）
  const phaseLabels = useTaxonomyStore((s) => s.projectPhases);
  const today = new Date().toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });

  // 本周周期范围（用于 StatCard 显示）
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
  const weekHasCurrent = latestWeekly?.period_start === weekRange.start
    && latestWeekly?.period_end === weekRange.end;

  return (
    <>
      <TopBar title="工作台" subtitle={today} />
      {/* v2.26.7：错误状态 — 防止查询失败时页面静默空白 */}
      {error ? (
        <div className="flex flex-1 items-center justify-center" data-testid="dashboard-error">
          <div className="text-center">
            <div className="text-sm font-medium text-destructive">工作台加载失败</div>
            <div className="mt-1 text-xs text-muted-foreground">
              {(error as Error)?.message ?? "请检查数据库连接后重试"}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/*
            v2.6.19 关键修复：去掉外层 ScrollArea。
            - v2.6.18 及之前用 <ScrollArea className="flex-1"> 包裹整页 → 滚动条出现，整页 1300+px 高
            - 新版：flex flex-1 flex-col 直接撑满剩余高度；中间 grid 用 min-h-0 flex-1 接管空间
            - 子 Card 内部用 ScrollArea 接管局部滚动（如项目总览 / 今日待办）
          */}
          <div
            className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3 overflow-y-auto bg-gradient-to-b from-background via-background to-secondary/20 p-4 lg:overflow-hidden"
            data-testid="dashboard-root"
          >
          {/* 1. 4 个 StatCard（全部可点击） */}
          <div
            className="grid grid-cols-2 gap-3 md:grid-cols-4"
            data-testid="dashboard-stats"
          >
            <StatCardLink
              to="/projects"
              icon={<Folder className="h-4 w-4" />}
              label="进行中项目"
              value={data?.active_projects ?? 0}
              sub="项目"
              accent="text-primary"
              testId="stat-projects"
            />
            <StatCardLink
              to="/tasks"
              icon={<CheckSquare className="h-4 w-4" />}
              label="今日待办"
              value={data?.today_todo ?? 0}
              sub={`已完成 ${data?.today_done ?? 0}`}
              accent="text-emerald-600"
              testId="stat-todo"
            />
            <StatCardLink
              to="/tasks"
              icon={<AlertCircle className="h-4 w-4" />}
              label="逾期任务"
              value={data?.overdue_tasks ?? 0}
              sub={data && data.overdue_tasks > 0 ? "需尽快处理" : "全部按时"}
              accent={
                data && data.overdue_tasks > 0
                  ? "text-destructive"
                  : "text-muted-foreground"
              }
              testId="stat-overdue"
            />
            <StatCardLink
              to="/reports"
              icon={<FileText className="h-4 w-4" />}
              label="本周周报"
              value={weekHasCurrent ? "已生成" : "未生成"}
              sub={
                weekHasCurrent
                  ? `${weekRange.start} ~ ${weekRange.end}`
                  : `周期 ${weekKey} · 共 ${reportStats?.total ?? 0} 份`
              }
              accent={weekHasCurrent ? "text-primary" : "text-muted-foreground"}
              testId="stat-weekly-report"
              highlight={weekHasCurrent}
            />
          </div>

          {/* 2. 中部两栏：项目总览 + 今日待办 */}
          <div
            className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2"
            data-testid="dashboard-middle"
          >
            <Card
              className="flex min-h-0 flex-col"
              data-testid="dashboard-projects"
            >
              <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-2 pt-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <FolderKanban className="h-4 w-4 text-primary" />
                  项目总览
                </CardTitle>
                <Button asChild variant="ghost" size="sm" className="h-6 px-2 text-[11px]">
                  <Link to="/projects">
                    查看全部 <ArrowRight className="ml-0.5 h-3 w-3" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="min-h-0 flex-1 overflow-auto px-3 pb-3">
                {isLoading ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    加载中…
                  </div>
                ) : !data || data.project_summaries.length === 0 ? (
                  <Empty
                    title="还没有项目"
                    desc="点击下方按钮创建你的第一个项目"
                    cta={
                      <Button asChild size="sm" className="h-7 text-xs">
                        <Link to="/projects">
                          <Plus className="mr-0.5 h-3 w-3" />新建项目
                        </Link>
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-1.5">
                    {data.project_summaries.slice(0, 6).map((p) => (
                      <Link
                        key={p.id}
                        to={`/projects/${p.id}`}
                        data-testid={`project-row-${p.id}`}
                        className="block rounded-md border border-border px-3 py-2 transition-colors hover:border-primary/50 hover:bg-secondary/40"
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-xs font-medium">
                              {p.name}
                            </span>
                            <Badge
                              variant="outline"
                              className="h-4 px-1 text-[9px]"
                            >
                              {phaseLabels[p.phase] ?? p.phase}
                            </Badge>
                            {p.overdue_count > 0 && (
                              <Badge
                                variant="destructive"
                                className="h-4 px-1 text-[9px]"
                              >
                                逾期 {p.overdue_count}
                              </Badge>
                            )}
                          </div>
                          <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                            {p.progress.completed}/{p.progress.total}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Progress
                            value={p.progress.completion_rate}
                            className="h-1.5 flex-1"
                          />
                          <span className="w-9 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
                            {p.progress.completion_rate.toFixed(0)}%
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card
              className="flex min-h-0 flex-col"
              data-testid="dashboard-todo"
            >
              <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-2 pt-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <ListTodo className="h-4 w-4 text-emerald-600" />
                  今日待办
                </CardTitle>
                <Button asChild variant="ghost" size="sm" className="h-6 px-2 text-[11px]">
                  <Link to="/tasks">
                    任务台 <ArrowRight className="ml-0.5 h-3 w-3" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="min-h-0 flex-1 overflow-auto px-2 pb-3">
                {isLoading ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    加载中…
                  </div>
                ) : !data || data.today_todo_list.length === 0 ? (
                  <Empty title="今日无待办" desc="享受一段专注时光 ☕" />
                ) : (
                  <div className="space-y-0.5">
                    {data.today_todo_list.slice(0, 6).map((t) => (
                      <Link
                        key={t.id}
                        to={`/tasks?focus=${t.id}`}
                        data-testid={`todo-row-${t.id}`}
                        className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary/60"
                      >
                        {/* v2.23.0：复选框替代圆点 — 颜色与优先级一致，点击完成任务
                            （stopPropagation 阻止触发 Link 跳转） */}
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={false}
                          data-testid={`todo-checkbox-${t.id}`}
                          title="标记完成"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            completeTask.mutate({ id: t.id, complete: true });
                          }}
                          className="group flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border-2 transition-colors hover:opacity-80"
                          style={{
                            borderColor: PRIORITY_COLORS[t.priority],
                          }}
                        >
                          {/* 未完成态为空；hover 时显示淡色勾提示可点击 */}
                          <Check
                            className="h-2.5 w-2.5 opacity-0 transition-opacity group-hover:opacity-50"
                            style={{ color: PRIORITY_COLORS[t.priority] }}
                          />
                        </button>
                        <span className="flex-1 truncate text-xs">
                          {t.title}
                        </span>
                        {t.project_name && (
                          <Badge
                            variant="outline"
                            className="h-4 max-w-[80px] shrink-0 truncate px-1 text-[9px]"
                          >
                            {t.project_name}
                          </Badge>
                        )}
                        <span
                          className={`shrink-0 text-[10px] tabular-nums ${
                            isOverdue(t.due_date)
                              ? "text-destructive"
                              : "text-muted-foreground"
                          }`}
                        >
                          {t.due_date ? formatDate(t.due_date) : ""}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 3. 云朵猫补水站（今日进度 + 近 7 天柱状图 + 快捷记录） */}
          <div className="shrink-0" data-testid="dashboard-water">
            <WaterStationCard />
          </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * 可点击的 StatCard（用 Link 包裹实现区域点击跳转）
 *
 * - v2.6.19 新增：与 v2.6.18 的不可点击 StatCard 对比，新增 `to` prop
 * - 视觉：hover 边框高亮 + 箭头图标
 */
function StatCardLink({
  to,
  icon,
  label,
  value,
  sub,
  accent,
  testId,
  highlight = false,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  value: number | string;
  sub?: string;
  accent?: string;
  testId?: string;
  /** v2.6.19：是否高亮（如「已生成」状态） */
  highlight?: boolean;
}) {
  return (
    <Link
      to={to}
      data-testid={testId}
      className={`group relative block overflow-hidden rounded-xl border border-border/70 bg-card p-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md ${
        highlight ? "border-primary/30 bg-primary/5" : ""
      }`}
    >
      <div className="mb-1.5 flex items-start justify-between">
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-lg bg-secondary/60 ${accent ?? ""}`}
        >
          {icon}
        </span>
        <ChevronRight className="mt-1 h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div
        className={`mt-0.5 text-2xl font-semibold leading-tight tabular-nums ${accent ?? ""}`}
      >
        {value}
      </div>
      {sub && (
        <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
          {sub}
        </div>
      )}
    </Link>
  );
}

function Empty({
  title,
  desc,
  cta,
}: {
  title: string;
  desc?: string;
  cta?: React.ReactNode;
}) {
  return (
    <div className="py-6 text-center">
      <div className="text-xs font-medium">{title}</div>
      {desc && <div className="mt-0.5 text-[10px] text-muted-foreground">{desc}</div>}
      {cta && <div className="mt-2">{cta}</div>}
    </div>
  );
}
