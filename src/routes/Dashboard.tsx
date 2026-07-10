import { useDashboard } from "@/hooks/useDashboard";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FocusStatsCard } from "@/components/features/focus/FocusStatsCard";
import { EnergyPanel } from "@/components/features/energy/EnergyPanel";
import { OverduePaymentsCard } from "@/components/features/payments/OverduePaymentsCard";
import { formatDate, formatRelativeTime, PRIORITY_LABELS, PRIORITY_COLORS, isOverdue } from "@/lib/format";
import { useTaxonomyStore } from "@/stores/taxonomy";
import { Link } from "react-router-dom";
import {
  Folder,
  CheckSquare,
  AlertCircle,
  FileText,
  Sparkles,
  Plus,
  ArrowRight,
} from "lucide-react";

export function Dashboard() {
  const { data, isLoading } = useDashboard();
  // v2.3.0：项目类型 / 阶段字典
  const typeLabels = useTaxonomyStore((s) => s.projectTypes);
  const phaseLabels = useTaxonomyStore((s) => s.projectPhases);
  const today = new Date().toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });

  return (
    <>
      <TopBar title="工作台" subtitle={today} />
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-7xl space-y-4 p-6">
          {/* 数据卡片 */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={<Folder className="h-5 w-5" />}
              label="进行中项目"
              value={data?.active_projects ?? 0}
              accent="text-primary"
            />
            <StatCard
              icon={<CheckSquare className="h-5 w-5" />}
              label="今日待办"
              value={data?.today_todo ?? 0}
              sub={`已完成 ${data?.today_done ?? 0}`}
              accent="text-success"
            />
            <StatCard
              icon={<AlertCircle className="h-5 w-5" />}
              label="逾期任务"
              value={data?.overdue_tasks ?? 0}
              sub={data && data.overdue_tasks > 0 ? "需尽快处理" : "全部按时"}
              accent={data && data.overdue_tasks > 0 ? "text-destructive" : "text-muted-foreground"}
            />
            <StatCard
              icon={<FileText className="h-5 w-5" />}
              label="本周周报"
              value="—"
              sub="尚未生成（M4 即将上线）"
              accent="text-muted-foreground"
            />
          </div>

          {/* 专注 + 能量 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <FocusStatsCard />
            <div className="lg:col-span-2">
              <EnergyPanel />
            </div>
          </div>

          {/* 项目总览 + 今日待办 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>项目总览</CardTitle>
                  <CardDescription>进行中的项目</CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/projects">查看全部 <ArrowRight className="ml-1 h-3 w-3" /></Link>
                </Button>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">加载中…</div>
                ) : !data || data.project_summaries.length === 0 ? (
                  <Empty
                    title="还没有项目"
                    desc="点击下方按钮创建你的第一个项目"
                    cta={
                      <Button asChild>
                        <Link to="/projects"><Plus className="mr-1 h-4 w-4" />新建项目</Link>
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {data.project_summaries.map((p) => (
                      <Link
                        key={p.id}
                        to={`/projects/${p.id}`}
                        className="block rounded-md border border-border p-3 transition-colors hover:border-primary/50 hover:bg-secondary/50"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{p.name}</span>
                            <Badge variant="outline" className="text-[10px]">
                              {typeLabels[p.project_type] ?? p.project_type}
                            </Badge>
                            <Badge variant="secondary" className="text-[10px]">
                              {phaseLabels[p.phase] ?? p.phase}
                            </Badge>
                          </div>
                          {p.overdue_count > 0 && (
                            <Badge variant="destructive" className="text-[10px]">
                              逾期 {p.overdue_count}
                            </Badge>
                          )}
                        </div>
                        <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                          <span>完成 {p.progress.completed}/{p.progress.total}</span>
                          <span className="text-mono">{p.progress.completion_rate.toFixed(0)}%</span>
                        </div>
                        <Progress value={p.progress.completion_rate} />
                        <div className="mt-2 flex gap-3 text-[11px] text-muted-foreground">
                          <span>待办 {p.todo_count}</span>
                          <span>本周 {p.week_task_count}</span>
                          {p.end_date && <span>预计 {formatDate(p.end_date)}</span>}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>今日待办</CardTitle>
                <CardDescription>按截止日期排序，最多 8 条</CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">加载中…</div>
                ) : !data || data.today_todo_list.length === 0 ? (
                  <Empty title="今日无待办" desc="享受一段专注时光 ☕" />
                ) : (
                  <div className="space-y-1">
                    {data.today_todo_list.map((t) => (
                      <Link
                        key={t.id}
                        to={`/tasks?focus=${t.id}`}
                        className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary"
                      >
                        <span
                          className="h-2 w-2 flex-shrink-0 rounded-full"
                          style={{ background: PRIORITY_COLORS[t.priority] }}
                        />
                        <span className="flex-1 truncate text-sm">{t.title}</span>
                        {t.project_name && (
                          <Badge variant="outline" className="text-[10px]">
                            {t.project_name}
                          </Badge>
                        )}
                        <span className={`text-[11px] ${isOverdue(t.due_date) ? "text-destructive" : "text-muted-foreground"}`}>
                          {t.due_date ? formatDate(t.due_date) : ""}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 周报 + 最近动态 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-accent" />
                  本周周报
                </CardTitle>
                <CardDescription>状态：尚未生成（M4 即将上线）</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                  <p>本周完成：<span className="text-foreground font-medium">{data?.week_done ?? 0}</span> 个任务</p>
                  <p className="mt-1">将基于 AI 自动汇总完成情况，并按模板生成 Markdown / Word 报告。</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>最近动态</CardTitle>
                <CardDescription>最新 10 条任务变更</CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">加载中…</div>
                ) : !data || data.recent_activities.length === 0 ? (
                  <Empty title="暂无动态" desc="创建任务后会显示在这里" />
                ) : (
                  <div className="space-y-2">
                    {data.recent_activities.map((a) => (
                      <div key={a.id} className="flex items-start gap-2 text-sm">
                        <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-primary" />
                        <div className="flex-1">
                          <p className="truncate">
                            <span className="text-muted-foreground">[{activityLabel(a.kind)}]</span>{" "}
                            <span>{a.title}</span>
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {a.project_name ?? "收件箱"} · {formatRelativeTime(a.at)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </ScrollArea>
    </>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  sub?: string;
  accent?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
          <span className={accent}>{icon}</span>
          <span>{label}</span>
        </div>
        <div className={`text-3xl font-semibold ${accent ?? ""}`}>{value}</div>
        {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function Empty({ title, desc, cta }: { title: string; desc?: string; cta?: React.ReactNode }) {
  return (
    <div className="py-8 text-center">
      <div className="text-sm font-medium">{title}</div>
      {desc && <div className="mt-1 text-xs text-muted-foreground">{desc}</div>}
      {cta && <div className="mt-3">{cta}</div>}
    </div>
  );
}

function activityLabel(kind: string) {
  switch (kind) {
    case "task_completed":
      return "完成";
    case "task_created":
      return "新建";
    default:
      return "更新";
  }
}
