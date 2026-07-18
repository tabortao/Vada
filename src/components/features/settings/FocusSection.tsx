/**
 * 专注计时设置卡片（v2.7.10 拆分）
 *
 * - 番茄钟默认时长（5–120 分钟）
 * - 提供 6 个 preset：15/25/30/45/60/90
 * - 支持 ±5 步进按钮 + 直接输入数字
 *
 * v2.7.10：从 src/routes/Settings.tsx 拆出，行为完全保留。
 */
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Timer, Plus, Minus } from "lucide-react";
import { cn } from "@/lib/cn";

interface Props {
  pomodoroMinutes: number;
  onChange: (v: number) => void;
}

export function FocusSection({ pomodoroMinutes, onChange }: Props) {
  // 合法范围 5-120 分钟
  const presets = [15, 25, 30, 45, 60, 90];
  const safe = Math.max(5, Math.min(120, pomodoroMinutes || 25));

  function step(delta: number) {
    const next = Math.max(5, Math.min(120, safe + delta));
    if (next !== safe) onChange(next);
  }

  return (
    <Card data-testid="settings-focus-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-primary" />
          专注计时
        </CardTitle>
        <CardDescription>番茄钟默认时长与计时行为</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-xs">番茄钟默认时长（分钟）</Label>
          <div className="mt-2 flex items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              className="h-8 w-8"
              onClick={() => step(-5)}
              disabled={safe <= 5}
              data-testid="settings-pomodoro-decrement"
              title="减少 5 分钟"
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <Input
              type="number"
              min={5}
              max={120}
              value={safe}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) onChange(Math.max(5, Math.min(120, Math.round(n))));
              }}
              className="h-8 w-20 text-center text-mono text-sm"
              data-testid="settings-pomodoro-minutes"
            />
            <Button
              size="icon"
              variant="outline"
              className="h-8 w-8"
              onClick={() => step(5)}
              disabled={safe >= 120}
              data-testid="settings-pomodoro-increment"
              title="增加 5 分钟"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <div className="ml-2 flex flex-wrap items-center gap-1.5">
              {presets.map((m) => (
                <button
                  key={m}
                  onClick={() => onChange(m)}
                  className={cn(
                    "rounded-md border px-2 py-1 text-[11px] transition-colors",
                    safe === m
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card hover:bg-secondary"
                  )}
                  data-testid={`settings-pomodoro-preset-${m}`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            范围 5–120 分钟。设置后立即生效，影响任务台与详情面板的番茄钟倒计时。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
