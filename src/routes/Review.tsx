import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent } from "@/components/ui/card";
import { Empty } from "@/components/features/common/Empty";
import { Brain, BarChart3, Sparkles } from "lucide-react";

export function Review() {
  return (
    <>
      <TopBar title="复盘" subtitle="日 / 周 / 月 / 年 多维度回顾" />
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-5xl space-y-4 p-6">
          <Card>
            <CardContent className="p-8">
              <Empty
                icon={<Brain className="h-10 w-10" />}
                title="复盘中心即将上线"
                desc="日/周/月/年四维复盘体系，AI 自动汇总完成情况、能量曲线、专注时长分布。计划于 M3 实现。"
              />
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Card>
              <CardContent className="space-y-2 p-4 text-sm">
                <p className="flex items-center gap-1.5 font-medium">
                  <BarChart3 className="h-3.5 w-3.5 text-primary" />
                  复盘维度
                </p>
                <ul className="ml-4 list-disc space-y-0.5 text-xs text-muted-foreground">
                  <li>日复盘：完成清单 + 能量值 + 心情标签</li>
                  <li>周复盘：完成率 + 专注分类 + 能量曲线</li>
                  <li>月复盘：项目对比 + 收款汇总</li>
                  <li>年复盘：完成率排名 + 全年总览</li>
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-4 text-sm">
                <p className="flex items-center gap-1.5 font-medium">
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                  AI 辅助
                </p>
                <p className="text-xs text-muted-foreground">
                  复盘中心将与 AI 助理深度集成：自动汇总 + 一句话总结 + 周报/月报生成（依赖 M4 周报模块）。
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </ScrollArea>
    </>
  );
}
