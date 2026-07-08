import { Activity, Clock, Hash, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFocusStats } from "@/hooks/useFocus";
import type { FocusStats } from "@/types/focus";
import { cn } from "@/lib/cn";

interface Props {
  /** 自定义类名 */
  className?: string;
}

/**
 * 将分钟数格式化为"X 小时 Y 分钟" / "Y 分钟"形式
 */
function formatMinutes(min: number): string {
  if (min <= 0) return "0 分钟";
  const hours = Math.floor(min / 60);
  const rest = min % 60;
  if (hours === 0) return `${rest} 分钟`;
  return `${hours} 小时 ${rest} 分钟`;
}

/**
 * 专注统计卡片
 *
 * 内容：
 * - 今日：累计分钟 / session 数
 * - 本周：累计分钟 / session 数
 * - 当前 session 运行中标识
 */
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

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-sm font-medium text-muted-foreground">
          <span className="flex items-center gap-2">
            <Activity className="h-4 w-4" />
            专注统计
          </span>
          {hasCurrent && (
            <Badge
              variant="default"
              data-testid="running-badge"
              className="bg-primary/15 text-primary"
            >
              <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              运行中
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pb-4">
        {/* 今日 */}
        <div>
          <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            今日
          </div>
          <div className="flex items-baseline justify-between">
            <div
              className="text-2xl font-semibold tabular-nums"
              data-testid="today-min"
            >
              {formatMinutes(s.today_total_min)}
            </div>
            <div
              className="flex items-center gap-1 text-xs text-muted-foreground"
              data-testid="today-count"
            >
              <Hash className="h-3 w-3" />
              {s.today_session_count} 次
            </div>
          </div>
        </div>

        {/* 本周 */}
        <div className="border-t pt-3">
          <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
            <TrendingUp className="h-3 w-3" />
            本周
          </div>
          <div className="flex items-baseline justify-between">
            <div
              className="text-2xl font-semibold tabular-nums"
              data-testid="week-min"
            >
              {formatMinutes(s.week_total_min)}
            </div>
            <div
              className="flex items-center gap-1 text-xs text-muted-foreground"
              data-testid="week-count"
            >
              <Hash className="h-3 w-3" />
              {s.week_session_count} 次
            </div>
          </div>
        </div>

        {/* 统计说明：focus_sessions.duration_min 已扣减暂停，等于任务实际花费的净时长 */}
        {(s.today_total_min > 0 || s.week_total_min > 0) && (
          <p className="border-t pt-2 text-[10px] leading-relaxed text-muted-foreground">
            统计数据来源于每次专注的净时长（已扣除暂停），与任务详情中"任务花费时间"累计一致。
          </p>
        )}
      </CardContent>
    </Card>
  );
}
