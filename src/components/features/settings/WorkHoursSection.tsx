/**
 * 「作息搭子」设置卡片（v2.31.0 / T-3125）
 *
 * 位置：设置 → 通知（NotificationSection 下方，不新增侧边栏分类）
 *
 * 包含：
 * 1. 启用开关 — 仅周一至周五生效，默认关闭
 * 2. 四个时间——上班 / 午休 / 下午上班 / 下班（`<input type="time">`），
 *    持久化由父组件 patch 负责
 * 3. 预览效果——调 `work_reminder_preview` 直接弹出当前时段的卡片（不受开关限制）
 *
 * 组件本身是受控的：只把用户操作回传给父组件，不自行读写 settings。
 */
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { AlarmClock, Eye } from "lucide-react";
import { toast } from "sonner";
import { call } from "@/lib/tauri";
import { errorMessage } from "@/lib/errors";
import type { Settings } from "@/types/settings";

/** 本卡片可写的 settings 子集 */
export type WorkHoursPatch = Partial<
  Pick<
    Settings,
    | "work_reminder_enabled"
    | "work_start_time"
    | "work_lunch_time"
    | "work_afternoon_time"
    | "work_end_time"
    | "work_reminder_auto_close_seconds"
  >
>;

interface Props {
  enabled: boolean;
  /** "HH:mm" */
  startTime: string;
  /** "HH:mm" */
  lunchTime: string;
  /** "HH:mm" */
  afternoonTime: string;
  /** "HH:mm" */
  endTime: string;
  /** v2.32.1：卡片自动关闭秒数（默认 5，3–60） */
  autoCloseSeconds: number;
  onChange: (patch: WorkHoursPatch) => void;
}

/** 单个时间字段（label + time input） */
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

export function WorkHoursSection({
  enabled,
  startTime,
  lunchTime,
  afternoonTime,
  endTime,
  autoCloseSeconds,
  onChange,
}: Props) {
  const [previewing, setPreviewing] = useState(false);

  /** 预览：按当前时刻弹出对应阶段的卡片（早安 / 午休 / 下午上班 / 下班） */
  async function handlePreview() {
    if (previewing) return;
    setPreviewing(true);
    try {
      await call("work_reminder_preview");
    } catch (e) {
      toast.error(`预览失败：${errorMessage(e)}`);
    } finally {
      setPreviewing(false);
    }
  }

  return (
    <Card data-testid="settings-work-hours-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlarmClock className="h-4 w-4 text-primary" />
          作息搭子
        </CardTitle>
        <CardDescription>
          工作日到点后，在主屏幕中上方弹出鼓励卡片（上班 / 午休 / 下午上班 / 下班）
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 启用开关 */}
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-sm font-medium">启用作息提醒</Label>
            <p className="mt-1 text-[11px] text-muted-foreground">
              仅周一至周五生效；Vada 需保持运行（可最小化到系统托盘）
            </p>
          </div>
          <Switch
            checked={enabled}
            onCheckedChange={(v) => onChange({ work_reminder_enabled: v })}
            data-testid="settings-work-reminder-switch"
          />
        </div>

        <Separator />

        {/* 四个作息时间 */}
        <div className="grid grid-cols-2 gap-3">
          <TimeField
            id="work-start-time"
            label="上班时间"
            value={startTime}
            disabled={!enabled}
            testId="settings-work-start"
            onChange={(v) => onChange({ work_start_time: v })}
          />
          <TimeField
            id="work-lunch-time"
            label="午休时间"
            value={lunchTime}
            disabled={!enabled}
            testId="settings-work-lunch"
            onChange={(v) => onChange({ work_lunch_time: v })}
          />
          <TimeField
            id="work-afternoon-time"
            label="下午上班"
            value={afternoonTime}
            disabled={!enabled}
            testId="settings-work-afternoon"
            onChange={(v) => onChange({ work_afternoon_time: v })}
          />
          <TimeField
            id="work-end-time"
            label="下班时间"
            value={endTime}
            disabled={!enabled}
            testId="settings-work-end"
            onChange={(v) => onChange({ work_end_time: v })}
          />
        </div>

        {/* v2.32.1：卡片停留时长 */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="work-auto-close" className="text-xs">
              卡片停留
            </Label>
            <div className="mt-1 flex items-center gap-1.5">
              <Input
                id="work-auto-close"
                type="number"
                min={3}
                max={60}
                step={1}
                value={autoCloseSeconds}
                disabled={!enabled}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (Number.isFinite(next)) {
                    onChange({ work_reminder_auto_close_seconds: next });
                  }
                }}
                onBlur={(e) => {
                  const next = Number(e.target.value);
                  const clamped = Number.isFinite(next)
                    ? Math.min(60, Math.max(3, Math.round(next)))
                    : 5;
                  if (clamped !== autoCloseSeconds) {
                    onChange({ work_reminder_auto_close_seconds: clamped });
                  }
                }}
                data-testid="settings-work-auto-close"
              />
              <span className="shrink-0 text-xs text-muted-foreground">秒</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            时间需按上班 → 午休 → 下午上班 → 下班递增；每个时段每天只提醒一次，错过 30
            分钟不再补弹。
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={handlePreview}
            disabled={previewing}
            data-testid="settings-work-preview"
            className="shrink-0"
          >
            <Eye className="mr-1 h-3.5 w-3.5" />
            预览效果
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
