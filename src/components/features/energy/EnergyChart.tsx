import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp } from "lucide-react";
import { ENERGY_COLORS } from "@/types/energy";
import { cn } from "@/lib/cn";

interface Props {
  /** 时间序列：YYYY-MM-DD → 能量值 */
  series: Array<{ date: string; energy: number | null }>;
  /** 自定义类名 */
  className?: string;
  /** 标题 */
  title?: string;
}

const BAR_HEIGHT = 100; // px
const BAR_GAP = 6; // px

/**
 * 简易能量曲线图（柱状条）
 *
 * 每条柱：高度按 energy / 10 归一化；颜色按 energy 档位取色；
 * 底部显示日期（每月 1 日、每周一、或 5 日间隔可显示完整日期）。
 */
export function EnergyChart({ series, className, title = "能量趋势" }: Props) {
  const max = 10;
  const barWidth = `calc((100% - ${(series.length - 1) * BAR_GAP}px) / ${Math.max(1, series.length)})`;

  // 选择显示哪些日期标签：只显示每月 1 日 / 每周一 / 今天
  const labelsToShow = new Set<string>();
  series.forEach((p) => {
    const d = new Date(p.date);
    if (d.getDate() === 1 || d.getDay() === 1) {
      labelsToShow.add(p.date);
    }
  });
  // 总是显示最后一条
  if (series.length > 0) {
    labelsToShow.add(series[series.length - 1].date);
  }

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <TrendingUp className="h-4 w-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pb-4">
        {series.length === 0 ? (
          <div
            className="py-8 text-center text-xs text-muted-foreground"
            data-testid="energy-chart-empty"
          >
            暂无数据
          </div>
        ) : (
          <div
            className="flex items-end"
            style={{ gap: `${BAR_GAP}px`, height: `${BAR_HEIGHT + 20}px` }}
            data-testid="energy-chart"
          >
            {series.map((p) => {
              const heightPx =
                p.energy == null ? 0 : Math.max(2, (p.energy / max) * BAR_HEIGHT);
              const color =
                p.energy == null ? "#E5E7EB" : ENERGY_COLORS[p.energy];
              return (
                <div
                  key={p.date}
                  className="flex flex-col items-center"
                  style={{ width: barWidth, minWidth: 0 }}
                >
                  <div
                    className="w-full rounded-t transition-all"
                    style={{
                      height: `${heightPx}px`,
                      backgroundColor: color,
                    }}
                    title={p.energy == null ? "无数据" : `${p.date}: ${p.energy}`}
                  />
                  {labelsToShow.has(p.date) && (
                    <div className="mt-1 text-[9px] text-muted-foreground">
                      {p.date.slice(5)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
