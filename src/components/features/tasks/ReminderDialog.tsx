/**
 * 任务提醒设置对话框
 *
 * - 使用 <input type="datetime-local" /> 选择提醒时间
 * - 默认提醒时间为当前时间 + 30 分钟
 * - 提供快速选择按钮：5分钟、15分钟、1小时、2小时、1天
 * - 支持设置、修改、取消提醒
 */

import { useState, useEffect, useCallback } from "react";
import { Bell, BellRing, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useReminder, useSetReminder, useRemoveReminder } from "@/hooks/useReminder";
import { formatDate, toLocalDatetimeInput } from "@/lib/format";
import type { Task } from "@/types/task";

/** 快速选择预设 */
const QUICK_OPTIONS = [
  { label: "5 分钟", minutes: 5 },
  { label: "15 分钟", minutes: 15 },
  { label: "1 小时", minutes: 60 },
  { label: "2 小时", minutes: 120 },
  { label: "1 天", minutes: 1440 },
] as const;

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task: Task;
}

export function ReminderDialog({ open, onOpenChange, task }: Props) {
  const { data: reminder } = useReminder(open ? task.id : undefined);
  const setReminder = useSetReminder();
  const removeReminder = useRemoveReminder();

  const [remindAt, setRemindAt] = useState("");

  // 打开对话框时初始化时间：已有提醒用提醒时间，否则用默认（当前时间+30分钟）
  useEffect(() => {
    if (open) {
      if (reminder) {
        // 提醒时间已是 ISO-8601 格式，转为本地时间显示
        setRemindAt(toLocalDatetimeInput(new Date(reminder.remind_at)));
      } else {
        const d = new Date(Date.now() + 30 * 60 * 1000);
        setRemindAt(toLocalDatetimeInput(d));
      }
    }
  }, [open, reminder]);

  /** 快速选择：设置 remindAt 为 now + minutes */
  const handleQuickSelect = useCallback((minutes: number) => {
    const d = new Date(Date.now() + minutes * 60 * 1000);
    setRemindAt(toLocalDatetimeInput(d));
  }, []);

  const handleSave = async () => {
    if (!remindAt) return;
    await setReminder.mutateAsync({
      task_id: task.id,
      remind_at: new Date(remindAt).toISOString(),
    });
    onOpenChange(false);
  };

  const handleRemove = async () => {
    await removeReminder.mutateAsync(task.id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {reminder ? (
              <BellRing className="h-4 w-4 text-amber-500" />
            ) : (
              <Bell className="h-4 w-4" />
            )}
            设置提醒
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* 任务标题 */}
          <p className="truncate text-sm text-muted-foreground">
            {task.title}
          </p>

          {/* 日期时间选择器 */}
          <div className="space-y-1.5">
            <Label htmlFor="reminder-time">提醒时间</Label>
            <Input
              id="reminder-time"
              type="datetime-local"
              value={remindAt}
              onChange={(e) => setRemindAt(e.target.value)}
            />
          </div>

          {/* 快速选择按钮 */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">快速选择</Label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_OPTIONS.map((opt) => (
                <Button
                  key={opt.minutes}
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => handleQuickSelect(opt.minutes)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>

          {/* 已有提醒信息 */}
          {reminder && (
            <p className="text-xs text-muted-foreground">
              当前提醒时间：{formatDate(reminder.remind_at)}
            </p>
          )}
        </div>

        <DialogFooter className="flex items-center gap-2 sm:justify-between">
          <div>
            {reminder && (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={handleRemove}
                disabled={removeReminder.isPending}
              >
                <Trash2 className="mr-1 h-3.5 w-3.5" />
                移除提醒
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={!remindAt || setReminder.isPending}
            >
              {setReminder.isPending ? "保存中…" : "确认设置提醒"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}