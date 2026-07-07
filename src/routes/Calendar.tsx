import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent } from "@/components/ui/card";
import { Empty } from "@/components/features/common/Empty";
import { CalendarDays, Sparkles } from "lucide-react";

export function CalendarPage() {
  return (
    <>
      <TopBar title="日历" subtitle="任务与项目时间线" />
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-5xl space-y-4 p-6">
          <Card>
            <CardContent className="p-8">
              <Empty
                icon={<CalendarDays className="h-10 w-10" />}
                title="日历视图即将上线"
                desc="支持月/周/日三种视图，按截止日期可视化任务分布。计划于 M2 任务台迭代中实现。"
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-xs text-muted-foreground">
              <p className="mb-1 flex items-center gap-1 font-medium text-foreground">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                本期功能（M1 阶段）
              </p>
              <p>本轮已落地：工作台、任务台（列表视图）、项目 CRUD、项目详情（基本信息 + 任务 Tab）。</p>
            </CardContent>
          </Card>
        </div>
      </ScrollArea>
    </>
  );
}
