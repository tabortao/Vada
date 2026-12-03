/**
 * 工作台「云朵猫补水站」卡片
 *
 * - 今日累计 / 每日目标进度
 * - 最近 7 天柱状图（纯 CSS，无图表库）
 * - 「喝一杯」快捷记录（调用 water_log_add）
 */
import { Droplets, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  useAddWaterLog,
  useWaterRecent,
  useWaterToday,
} from "@/hooks/useWaterReminder";
import { useSettings } from "@/hooks/useSettings";
import { cn } from "@/lib/cn";

/** 每日建议饮水量（ml）；仅用于进度展示，不写库 */
const DAILY_GOAL_ML = 2000;

interface Props {
  className?: string;
}

/** `YYYY-MM-DD` → `MM-DD` */
function shortDate(date: string): string {
  return date.length >= 10 ? date.slice(5) : date;
}

export function WaterStationCard({ className }: Props) {
  const { data: today } = useWaterToday();
  const { data: recent = [] } = useWaterRecent(7);
  const { data: settings } = useSettings();
  const addLog = useAddWaterLog();

  const cupMl = settings?.water_cup_ml ?? 250;
  const totalMl = today?.total_ml ?? 0;
  const cups = today?.cups ?? 0;
  const percent = Math.min(100, Math.round((totalMl / DAILY_GOAL_ML) * 100));

  // 后端按日期倒序（今天在最前）；图表从左到右按时间正序
  const series = [...recent].reverse();
  const maxValue = Math.max(...series.map((d) => d.total_ml), 1);

  return (
    <Card
      className={cn(
        "overflow-hidden bg-gradient-to-br from-primary/5 via-card to-accent/5",
        className,
      )}
      data-testid="water-station-card"
    >
      <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-2 pt-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Droplets className="h-3.5 w-3.5" />
          </span>
          云朵猫补水站
        </CardTitle>
        <Button
          size="sm"
          className="h-7 px-2.5 text-[11px]"
          onClick={() => addLog.mutate(cupMl)}
          disabled={addLog.isPending}
          data-testid="water-quick-add"
        >
          <Plus className="mr-0.5 h-3 w-3" />
          喝一杯 {cupMl}ml
        </Button>
      </CardHeader>

      <CardContent className="grid grid-cols-1 gap-4 px-4 pb-3 md:grid-cols-[200px_1fr]">
        {/* 今日进度 */}
        <div className="flex flex-col justify-center rounded-lg border border-border/60 bg-card/60 p-3">
          <div className="flex items-baseline gap-1">
            <span
              className="text-2xl font-semibold tabular-nums"
              data-testid="water-today-total"
            >
              {totalMl}
            </span>
            <span className="text-[11px] text-muted-foreground">
              ml / {DAILY_GOAL_ML}ml
            </span>
          </div>
          <Progress value={percent} className="mt-2 h-1.5" />
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
            <span data-testid="water-today-cups">今日 {cups} 杯</span>
            <span>{percent}%</span>
          </div>
        </div>

        {/* 近 7 天柱状图 */}
        <div className="flex min-h-[96px] flex-col">
          <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>近 7 天</span>
            <span>单位 ml</span>
          </div>
          {series.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-[11px] text-muted-foreground">
              暂无饮水记录
            </div>
          ) : (
            <div
              className="flex flex-1 items-end gap-1.5"
              data-testid="water-7day-chart"
            >
              {series.map((d) => {
                const height = Math.max(
                  3,
                  Math.round((d.total_ml / maxValue) * 100),
                );
                const isToday = d.date === today?.date;
                return (
                  <div
                    key={d.date}
                    className="flex min-w-0 flex-1 flex-col items-center"
                  >
                    <div className="flex h-20 w-full items-end">
                      <div
                        className={cn(
                          "w-full rounded-t transition-all",
                          isToday ? "bg-primary" : "bg-primary/35",
                        )}
                        style={{ height: `${height}%` }}
                        title={`${d.date}: ${d.total_ml}ml`}
                      />
                    </div>
                    <span
                      className={cn(
                        "mt-1 text-[9px] tabular-nums",
                        isToday ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {shortDate(d.date)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
