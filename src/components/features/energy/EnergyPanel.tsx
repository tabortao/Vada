import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useCreateEnergy, useDeleteEnergy, useEnergyList, useEnergyStats } from "@/hooks/useEnergy";
import { EnergySlider } from "./EnergySlider";
import { EnergyChart } from "./EnergyChart";
import { Zap, Activity, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

interface Props {
  /** 自定义类名 */
  className?: string;
}

/**
 * 能量记录面板
 *
 * 整合：能量自评 + 今日/本周平均 + 趋势图 + 最近记录列表
 */
export function EnergyPanel({ className }: Props) {
  const { data: stats } = useEnergyStats();
  const { data: records = [] } = useEnergyList({ limit: 30 });
  const createMutation = useCreateEnergy();
  const deleteMutation = useDeleteEnergy();

  const [value, setValue] = useState(7);
  const [note, setNote] = useState("");

  const handleSubmit = async () => {
    await createMutation.mutateAsync({
      energy: value,
      note: note.trim() === "" ? null : note.trim(),
      mood: null,
      recorded_at: null,
    });
    setNote("");
  };

  // 构造最近 14 天序列（含无数据填充 null）
  const today = new Date();
  const series: Array<{ date: string; energy: number | null }> = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    // 找这一天的最后一条记录
    const dayRecord = records
      .filter((r) => r.recorded_at.startsWith(ymd))
      .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))[0];
    series.push({ date: ymd, energy: dayRecord?.energy ?? null });
  }

  return (
    <div className={cn("space-y-3", className)}>
      {/* 统计概览 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between text-sm font-medium text-muted-foreground">
            <span className="flex items-center gap-2">
              <Activity className="h-4 w-4" />
              能量概览
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 pb-4">
          <div>
            <div className="text-xs text-muted-foreground">今日平均</div>
            <div
              className="text-2xl font-semibold tabular-nums"
              data-testid="energy-today-avg"
            >
              {stats?.today_count ? stats.today_avg.toFixed(1) : "—"}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {stats?.today_count ?? 0} 次记录
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">本周平均</div>
            <div
              className="text-2xl font-semibold tabular-nums"
              data-testid="energy-week-avg"
            >
              {stats?.week_count ? stats.week_avg.toFixed(1) : "—"}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {stats?.week_count ?? 0} 次记录
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 滑块自评 */}
      <EnergySlider
        value={value}
        onChange={setValue}
        note={note}
        onNoteChange={setNote}
        onSubmit={handleSubmit}
        isSubmitting={createMutation.isPending}
        submitLabel="保存这次记录"
      />

      {/* 趋势图 */}
      <EnergyChart series={series} />

      {/* 最近记录 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Zap className="h-4 w-4" />
            最近记录
          </CardTitle>
          <CardDescription>最多 30 条</CardDescription>
        </CardHeader>
        <CardContent className="pb-4">
          {records.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              暂无记录
            </div>
          ) : (
            <div className="space-y-1">
              {records.slice(0, 10).map((r) => (
                <div
                  key={r.id}
                  className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary/40"
                  data-testid="energy-record-row"
                >
                  <div
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                    style={{ backgroundColor: "#5B5BD6" }}
                  >
                    {r.energy}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-xs">{r.note ?? "—"}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {formatDateTime(r.recorded_at)}
                      {r.mood ? ` · ${r.mood}` : ""}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-0 group-hover:opacity-100"
                    onClick={() => deleteMutation.mutate(r.id)}
                    disabled={deleteMutation.isPending}
                    data-testid="energy-delete"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
