import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCreateEnergy, useDeleteEnergy, useEnergyList, useEnergyStats } from "@/hooks/useEnergy";
import { EnergySlider } from "./EnergySlider";
import { EnergyChart } from "./EnergyChart";
import { Zap, Activity, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ENERGY_COLORS } from "@/types/energy";

interface Props {
  /** 自定义类名 */
  className?: string;
  /**
   * v2.6.19：紧凑模式（工作台专用）
   *
   * - 概览 2 指标 + 自评按钮网格 + 备注 + 保存按钮 → 同一行（节省垂直空间）
   * - 趋势图 + 最近记录 → 左右并排（节省垂直空间）
   * - 最近记录限制 5 条（默认 10 条）
   * - 默认 `false`（保持原行为，向后兼容）
   */
  compact?: boolean;
}

/**
 * 能量记录面板
 *
 * 整合：能量自评 + 今日/本周平均 + 趋势图 + 最近记录列表
 *
 * v2.6.19 新增 `compact` 模式（工作台专用）：
 * - 横向布局：概览 | 自评 | 趋势图 | 最近记录 同一行
 * - 节省垂直空间约 50%
 */
export function EnergyPanel({ className, compact = false }: Props) {
  const { data: stats } = useEnergyStats();
  const { data: records = [] } = useEnergyList({ limit: compact ? 5 : 30 });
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

  // 紧凑模式：横向布局（概览 + 自评 + 趋势图 + 最近记录）
  if (compact) {
    return (
      <Card
        className={cn("overflow-hidden", className)}
        data-testid="energy-panel-compact"
      >
        <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-2 pt-3">
          <CardTitle className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Activity className="h-3.5 w-3.5" />
            能力概览
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3">
          <div
            className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-[160px_1fr_280px]"
            data-testid="energy-compact-layout"
          >
            {/* 左：概览 + 紧凑自评（合并到一列） */}
            <div className="flex flex-col gap-2">
              {/* 概览 2 指标（横排） */}
              <div className="grid grid-cols-2 gap-2 rounded-md border border-border p-2">
                <div>
                  <div className="text-[9px] text-muted-foreground">今日</div>
                  <div
                    className="text-lg font-semibold leading-none tabular-nums"
                    data-testid="energy-today-avg"
                  >
                    {stats?.today_count ? stats.today_avg.toFixed(1) : "—"}
                  </div>
                  <div className="mt-0.5 text-[9px] text-muted-foreground">
                    {stats?.today_count ?? 0} 次
                  </div>
                </div>
                <div>
                  <div className="text-[9px] text-muted-foreground">本周</div>
                  <div
                    className="text-lg font-semibold leading-none tabular-nums"
                    data-testid="energy-week-avg"
                  >
                    {stats?.week_count ? stats.week_avg.toFixed(1) : "—"}
                  </div>
                  <div className="mt-0.5 text-[9px] text-muted-foreground">
                    {stats?.week_count ?? 0} 次
                  </div>
                </div>
              </div>
              {/* 紧凑自评（5x2 网格 + 备注 + 提交） */}
              <CompactEnergyForm
                value={value}
                onChange={setValue}
                note={note}
                onNoteChange={setNote}
                onSubmit={handleSubmit}
                isSubmitting={createMutation.isPending}
              />
            </div>

            {/* 中：趋势图（无 Card 包裹） */}
            <div className="flex min-h-0 flex-col rounded-md border border-border p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
                <Zap className="h-3 w-3" />
                14 天趋势
              </div>
              <div className="min-h-0 flex-1">
                <EnergyChart series={series} className="border-0 shadow-none" title="趋势" />
              </div>
            </div>

            {/* 右：最近记录 5 条 */}
            <div className="flex min-h-0 flex-col rounded-md border border-border p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
                <Zap className="h-3 w-3" />
                最近 5 条
              </div>
              {records.length === 0 ? (
                <div className="py-3 text-center text-[10px] text-muted-foreground">
                  暂无记录
                </div>
              ) : (
                <div className="min-h-0 flex-1 space-y-0.5 overflow-auto">
                  {records.slice(0, 5).map((r) => (
                    <div
                      key={r.id}
                      className="group flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-secondary/40"
                      data-testid="energy-record-row"
                    >
                      <div
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                        style={{ backgroundColor: "#5B5BD6" }}
                      >
                        {r.energy}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[10px]">{r.note ?? "—"}</div>
                        <div className="truncate text-[9px] text-muted-foreground">
                          {formatDateTime(r.recorded_at)}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 opacity-0 group-hover:opacity-100"
                        onClick={() => deleteMutation.mutate(r.id)}
                        disabled={deleteMutation.isPending}
                        data-testid="energy-delete"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // 默认模式（v2.6.18 及之前）：垂直布局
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

/**
 * v2.6.19：紧凑模式自评表单（横排 5x2 按钮 + 单行备注 + 提交）
 *
 * - 10 个能量档按钮：横排 5 个 × 2 行（节省垂直空间）
 * - 备注：单行 input（不展开 textarea）
 * - 提交：单按钮
 *
 * 与原 EnergySlider 区别：
 * - 5 列网格（原为 5 列，但有"当前值大显示"占据单独一行）
 * - 隐藏"当前值大显示"（按钮本身的 active 状态已足够辨识）
 * - 备注用 Input 而非 Textarea
 */
function CompactEnergyForm({
  value,
  onChange,
  note,
  onNoteChange,
  onSubmit,
  isSubmitting,
}: {
  value: number;
  onChange: (v: number) => void;
  note: string;
  onNoteChange: (v: string) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-border p-2">
      <div className="text-[10px] font-medium text-muted-foreground">自评</div>
      {/* 5x2 能量档按钮 */}
      <div className="grid grid-cols-5 gap-1" data-testid="energy-compact-grid">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
          const isActive = n === value;
          const color = ENERGY_COLORS[n];
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              data-testid={`energy-option-${n}`}
              className={cn(
                "rounded border py-0.5 text-[11px] font-semibold transition-all",
                isActive
                  ? "scale-105 border-transparent text-white shadow-soft"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
              style={
                isActive
                  ? { backgroundColor: color, color: "#fff" }
                  : undefined
              }
            >
              {n}
            </button>
          );
        })}
      </div>
      {/* 备注 + 提交（一行） */}
      <div className="flex items-center gap-1">
        <Textarea
          data-testid="energy-note"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="备注（可选）"
          rows={1}
          className="min-h-0 flex-1 resize-none px-2 py-1 text-[10px]"
        />
        <Button
          size="sm"
          onClick={onSubmit}
          disabled={isSubmitting}
          data-testid="energy-submit"
          className="h-6 shrink-0 px-2 text-[10px]"
        >
          保存
        </Button>
      </div>
    </div>
  )
}
