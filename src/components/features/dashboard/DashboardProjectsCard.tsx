/**
 * 工作台「项目总览」辅栏卡片（v2.37.0 工作台 UI 美化）
 *
 * - 去「盒中盒」：移除每项外框，改为轻盈列表行 + hover 背景高亮
 * - 智能排序：有逾期 > 有未完成待办 > 进度未达 100% > 稳定顺序
 * - 数量控制：默认只展示最需关注的 5 个活跃项目
 * - 纤细进度条（4px），100% 项目使用柔和完成态颜色
 */
import { Link } from "react-router-dom";
import { ArrowRight, FolderKanban, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useTaxonomyStore } from "@/stores/taxonomy";
import { cn } from "@/lib/cn";
import type { ProjectSummary } from "@/types/dashboard";

/** 展示上限（4~5 条保持右栏节奏紧凑） */
const MAX_VISIBLE = 5;

interface Props {
  projects: ProjectSummary[];
  isLoading: boolean;
}

/**
 * 智能排序：真正需要跟进的项目优先，避免 100% 已完成项目占满视口
 * （无 updated_at 字段，末尾保持后端原始顺序作为稳定兜底）
 */
export function sortProjectsForOverview(
  projects: ProjectSummary[],
): ProjectSummary[] {
  return [...projects].sort((a, b) => {
    const score = (p: ProjectSummary) => {
      if (p.overdue_count > 0) return 0;
      if (p.todo_count > 0) return 1;
      if (p.progress.completion_rate < 100) return 2;
      return 3;
    };
    return score(a) - score(b);
  });
}

export function DashboardProjectsCard({ projects, isLoading }: Props) {
  const phaseLabels = useTaxonomyStore((s) => s.projectPhases);
  const visible = sortProjectsForOverview(projects).slice(0, MAX_VISIBLE);

  return (
    <Card
      className="flex min-h-0 flex-1 flex-col border-border/60 shadow-sm"
      data-testid="dashboard-projects"
    >
      <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-1.5 pt-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
            <FolderKanban className="h-3.5 w-3.5" />
          </span>
          项目总览
        </CardTitle>
        <Button asChild variant="ghost" size="sm" className="h-6 px-2 text-[11px]">
          <Link to="/projects">
            查看全部 <ArrowRight className="ml-0.5 h-3 w-3" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="min-h-0 flex-1 overflow-auto px-2 pb-2">
        {isLoading ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            加载中…
          </div>
        ) : visible.length === 0 ? (
          <div className="py-6 text-center">
            <div className="text-xs font-medium">还没有项目</div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              点击下方按钮创建你的第一个项目
            </div>
            <Button asChild size="sm" className="mt-2 h-7 text-xs">
              <Link to="/projects">
                <Plus className="mr-0.5 h-3 w-3" />
                新建项目
              </Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-0.5">
            {visible.map((p) => {
              const rate = p.progress.completion_rate;
              const done = rate >= 100;
              return (
                <Link
                  key={p.id}
                  to={`/projects/${p.id}`}
                  data-testid={`project-row-${p.id}`}
                  className="block rounded-lg px-2.5 py-2 transition-colors hover:bg-secondary/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-xs font-medium">
                        {p.name}
                      </span>
                      <Badge
                        variant="secondary"
                        className="h-4 shrink-0 border-transparent bg-muted px-1.5 text-[9px] font-normal text-muted-foreground"
                      >
                        {phaseLabels[p.phase] ?? p.phase}
                      </Badge>
                      {p.overdue_count > 0 && (
                        <Badge
                          variant="destructive"
                          className="h-4 shrink-0 border-transparent bg-destructive/10 px-1.5 text-[9px] font-normal text-destructive"
                        >
                          逾期 {p.overdue_count}
                        </Badge>
                      )}
                    </div>
                    <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                      {p.progress.completed}/{p.progress.total} ·{" "}
                      {rate.toFixed(0)}%
                    </span>
                  </div>
                  <Progress
                    value={rate}
                    className="mt-1.5 h-1 bg-secondary/70"
                    indicatorClassName={cn(
                      "duration-500",
                      done ? "bg-success/70" : "bg-primary/80",
                    )}
                  />
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
