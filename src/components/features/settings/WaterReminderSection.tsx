/**
 * 「云朵猫补水站」设置卡片（v2.32.0 / T-3126）
 *
 * 位置：设置 → 通知（WorkHoursSection 下方）
 *
 * 包含：
 * 1. 喝水提醒开关（默认关闭）
 * 2. 工作时段 + 午休跳过时段（4 个 time input）
 * 3. 提醒间隔（默认 30 分钟）/ 单次水量（默认 250ml）
 * 4. 站立提醒（饮水后默认 20 分钟起身活动）
 * 5. 今日累计 + 最近 7 天统计
 * 6. 预览按钮（喝水 / 站立）
 *
 * 组件为受控：只回传 patch，不自行读写 settings。
 */
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Droplets, Eye, Timer } from "lucide-react";
import { usePreviewWaterReminder, useWaterRecent, useWaterToday } from "@/hooks/useWaterReminder";
import type { Settings } from "@/types/settings";

/** 本卡片可写的 settings 子集 */
export type WaterReminderPatch = Partial<
  Pick<
    Settings,
    | "water_reminder_enabled"
    | "water_start_time"
    | "water_end_time"
    | "water_lunch_start"
    | "water_lunch_end"
    | "water_interval_minutes"
    | "water_cup_ml"
    | "water_reminder_auto_close_seconds"
    | "water_stand_auto_close_seconds"
    | "water_stand_reminder_enabled"
    | "water_stand_delay_minutes"
  >
>;

interface Props {
  enabled: boolean;
  startTime: string;
  endTime: string;
  lunchStart: string;
  lunchEnd: string;
  intervalMinutes: number;
  cupMl: number;
  /** v2.32.1：喝水卡片停留秒数（默认 10，3–60） */
  drinkCloseSeconds: number;
  /** v2.32.1：站立卡片停留秒数（默认 10，3–60） */
  standCloseSeconds: number;
  standEnabled: boolean;
  standDelayMinutes: number;
  onChange: (patch: WaterReminderPatch) => void;
}

/** 单个时间字段 */
function TimeField(props: {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  testId: string;
  onChange: (value: string) => void;
}) {
  const { id, label, value, disabled, testId, onChange } = props;
  return (
    <div>
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        type="time"
        step={60}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="mt-1"
      />
    </div>
  );
}

/** 数字字段（失焦时夹到范围内，避免空值/越界写库） */
function NumberField(props: {
  id: string;
  label: string;
  suffix: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  testId: string;
  onChange: (value: number) => void;
}) {
  const { id, label, suffix, value, min, max, disabled, testId, onChange } = props;
  return (
    <div>
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <div className="mt-1 flex items-center gap-1.5">
        <Input
          id={id}
          type="number"
          min={min}
          max={max}
          step={1}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Number.isFinite(next)) onChange(next);
          }}
          onBlur={(e) => {
            const next = Number(e.target.value);
            const clamped = Number.isFinite(next)
              ? Math.min(max, Math.max(min, Math.round(next)))
              : min;
            if (clamped !== value) onChange(clamped);
          }}
          data-testid={testId}
        />
        <span className="shrink-0 text-xs text-muted-foreground">{suffix}</span>
      </div>
    </div>
  );
}

/** `11-20` 简写日期 */
function shortDate(date: string): string {
  const parts = date.split("-");
  return parts.length === 3 ? `${parts[1]}-${parts[2]}` : date;
}

export function WaterReminderSection({
  enabled,
  startTime,
  endTime,
  lunchStart,
  lunchEnd,
  intervalMinutes,
  cupMl,
  drinkCloseSeconds,
  standCloseSeconds,
  standEnabled,
  standDelayMinutes,
  onChange,
}: Props) {
  const [previewing, setPreviewing] = useState<"drink" | "stand" | null>(null);
  const preview = usePreviewWaterReminder();
  const today = useWaterToday();
  const recent = useWaterRecent(7);

  async function handlePreview(kind: "drink" | "stand") {
    if (previewing) return;
    setPreviewing(kind);
    try {
      await preview.mutateAsync(kind);
    } finally {
      setPreviewing(null);
    }
  }

  const totalMl = today.data?.total_ml ?? 0;
  const cups = today.data?.cups ?? 0;

  return (
    <Card data-testid="settings-water-reminder-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Droplets className="h-4 w-4 text-primary" />
          云朵猫补水站
        </CardTitle>
        <CardDescription>
          工作时段内定时提醒喝水，并在饮水后提醒起身活动；主屏右下角弹出，5 秒自动关闭
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 总开关 */}
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-sm font-medium">启用喝水提醒</Label>
            <p className="mt-1 text-[11px] text-muted-foreground">
              仅周一至周五、工作时段内提醒；首次在工作开始后 5 分钟（与作息提醒错开）
            </p>
          </div>
          <Switch
            checked={enabled}
            onCheckedChange={(v) => onChange({ water_reminder_enabled: v })}
            data-testid="settings-water-switch"
          />
        </div>

        <Separator />

        {/* 工作时段 + 午休 */}
        <div className="grid grid-cols-2 gap-3">
          <TimeField
            id="water-start-time"
            label="工作开始"
            value={startTime}
            disabled={!enabled}
            testId="settings-water-start"
            onChange={(v) => onChange({ water_start_time: v })}
          />
          <TimeField
            id="water-end-time"
            label="工作结束"
            value={endTime}
            disabled={!enabled}
            testId="settings-water-end"
            onChange={(v) => onChange({ water_end_time: v })}
          />
          <TimeField
            id="water-lunch-start"
            label="午休开始"
            value={lunchStart}
            disabled={!enabled}
            testId="settings-water-lunch-start"
            onChange={(v) => onChange({ water_lunch_start: v })}
          />
          <TimeField
            id="water-lunch-end"
            label="午休结束"
            value={lunchEnd}
            disabled={!enabled}
            testId="settings-water-lunch-end"
            onChange={(v) => onChange({ water_lunch_end: v })}
          />
        </div>

        {/* 间隔 + 单次水量 */}
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="water-interval"
            label="提醒间隔"
            suffix="分钟"
            value={intervalMinutes}
            min={10}
            max={180}
            disabled={!enabled}
            testId="settings-water-interval"
            onChange={(v) => onChange({ water_interval_minutes: v })}
          />
          <NumberField
            id="water-cup"
            label="单次水量"
            suffix="ml"
            value={cupMl}
            min={50}
            max={1000}
            disabled={!enabled}
            testId="settings-water-cup"
            onChange={(v) => onChange({ water_cup_ml: v })}
          />
        </div>

        {/* v2.32.1：卡片停留时长（喝水 / 站立分别配置） */}
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="water-close-seconds"
            label="喝水卡片停留"
            suffix="秒"
            value={drinkCloseSeconds}
            min={3}
            max={60}
            disabled={!enabled}
            testId="settings-water-close-seconds"
            onChange={(v) => onChange({ water_reminder_auto_close_seconds: v })}
          />
          <NumberField
            id="water-stand-close-seconds"
            label="站立卡片停留"
            suffix="秒"
            value={standCloseSeconds}
            min={3}
            max={60}
            disabled={!enabled}
            testId="settings-water-stand-close-seconds"
            onChange={(v) => onChange({ water_stand_auto_close_seconds: v })}
          />
        </div>

        <Separator />

        {/* 站立提醒 */}
        <div className="flex items-center justify-between">
          <div>
            <Label className="flex items-center gap-1.5 text-sm font-medium">
              <Timer className="h-3.5 w-3.5 text-muted-foreground" />
              饮水后站立提醒
            </Label>
            <p className="mt-1 text-[11px] text-muted-foreground">
              每次记录饮水后，坐满设定时间提醒起身活动 2 分钟
            </p>
          </div>
          <Switch
            checked={standEnabled}
            onCheckedChange={(v) => onChange({ water_stand_reminder_enabled: v })}
            disabled={!enabled}
            data-testid="settings-water-stand-switch"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="water-stand-delay"
            label="饮水后延迟"
            suffix="分钟"
            value={standDelayMinutes}
            min={5}
            max={60}
            disabled={!enabled || !standEnabled}
            testId="settings-water-stand-delay"
            onChange={(v) => onChange({ water_stand_delay_minutes: v })}
          />
        </div>

        <Separator />

        {/* 今日 + 最近 7 天 */}
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-muted-foreground">今日已饮</span>
            <span data-testid="settings-water-today" className="text-sm font-semibold">
              {totalMl}ml（{cups} 杯）
            </span>
          </div>
          <div
            data-testid="settings-water-recent"
            className="mt-2 flex flex-wrap gap-1.5"
          >
            {(recent.data ?? []).map((d) => (
              <span
                key={d.date}
                className="rounded-md bg-secondary/60 px-1.5 py-0.5 text-[10.5px] text-muted-foreground"
              >
                {shortDate(d.date)} · {d.total_ml}ml
              </span>
            ))}
          </div>
        </div>

        {/* 预览 */}
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handlePreview("stand")}
            disabled={previewing !== null}
            data-testid="settings-water-preview-stand"
          >
            <Eye className="mr-1 h-3.5 w-3.5" />
            预览站立
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handlePreview("drink")}
            disabled={previewing !== null}
            data-testid="settings-water-preview-drink"
          >
            <Eye className="mr-1 h-3.5 w-3.5" />
            预览喝水
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
