/**
 * 工作台「云朵猫补水站」卡片（v2.37.0 工作台 UI 美化）
 *
 * 置于右侧辅栏（约 42% 宽），重构为「上下双区」紧凑布局：
 * - 上半区：迷你环形进度 + 今日累计/杯数 + 主色「喝一杯」按钮（即时动画反馈）
 * - 下半区：近 7 天紧凑柱状图，每根柱子带 Radix Tooltip（日期 + 毫升数）
 *
 * 颜色全部使用主题语义 token（--primary 等），不硬编码色值。
 */
import { Droplets, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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

/** 迷你环形进度 + 中心水滴图标（跟随用户主色） */
function WaterRing({ percent }: { percent: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, percent));
  const dash = (clamped / 100) * c;
  return (
    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
      <svg
        width="44"
        height="44"
        viewBox="0 0 44 44"
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          strokeWidth="3.5"
          className="stroke-primary/15"
        />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
          className="stroke-primary transition-all duration-500"
        />
      </svg>
      <Droplets className="absolute h-4 w-4 text-primary" />
    </div>
  );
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
    <TooltipProvider delayDuration={150}>
      <Card
        className={cn(
          "overflow-hidden border-border/60 bg-card shadow-sm",
          className,
        )}
        data-testid="water-station-card"
      >
        <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-1.5 pt-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Droplets className="h-3.5 w-3.5" />
            </span>
            云朵猫补水站
          </CardTitle>
          <span className="text-[10px] text-muted-foreground">
            目标 {DAILY_GOAL_ML} ml
          </span>
        </CardHeader>

        <CardContent className="space-y-3 px-4 pb-3">
          {/* 上半区：实时状态 + 一键补水 */}
          <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary/25 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <WaterRing percent={percent} />
              <div className="min-w-0">
                <div className="flex items-baseline gap-1">
                  <span
                    className="text-xl font-semibold leading-none tabular-nums text-foreground"
                    data-testid="water-today-total"
                  >
                    {totalMl}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    / {DAILY_GOAL_ML} ml
                  </span>
                </div>
                <div
                  className="mt-1 text-[10px] tabular-nums text-muted-foreground"
                  data-testid="water-today-cups"
                >
                  今日 {cups} 杯 · {percent}%
                </div>
              </div>
            </div>
            <Button
              size="sm"
              className="h-8 shrink-0 rounded-full px-3 text-[11px] transition-transform active:scale-95"
              onClick={() => addLog.mutate(cupMl)}
              disabled={addLog.isPending}
              data-testid="water-quick-add"
            >
              <Plus className="mr-0.5 h-3 w-3" />
              喝一杯 {cupMl}ml
            </Button>
          </div>

          {/* 下半区：近 7 天紧凑柱状图 */}
          <div className="flex min-h-[92px] flex-col">
            <div className="mb-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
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
                    4,
                    Math.round((d.total_ml / maxValue) * 100),
                  );
                  const isToday = d.date === today?.date;
                  const label = shortDate(d.date);
                  return (
                    <Tooltip key={d.date}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 cursor-default flex-col items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`${label} 饮水 ${d.total_ml} 毫升`}
                        >
                          <div className="flex h-16 w-full items-end">
                            <div
                              data-testid={`water-bar-${d.date}`}
                              className={cn(
                                "w-full rounded-t-md transition-all duration-500",
                                isToday
                                  ? "bg-primary"
                                  : "bg-primary/25 hover:bg-primary/40",
                              )}
                              style={{ height: `${height}%` }}
                            />
                          </div>
                          <span
                            className={cn(
                              "mt-1 text-[9px] tabular-nums",
                              isToday
                                ? "font-medium text-primary"
                                : "text-muted-foreground",
                            )}
                          >
                            {label}
                          </span>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {label}：{d.total_ml} ml
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}
