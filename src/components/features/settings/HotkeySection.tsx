/**
 * 快捷录入全局快捷键设置卡片（v2.7.0 / T-1100 / v2.7.10 拆分）
 *
 * 功能：
 * - 显示当前快捷键字符串（Input 只读）
 * - 「录制」按钮：点击进入录制模式，捕获下一个 keydown → 转 Tauri 格式
 * - 「启用」开关：把 hotkey 设为 null（用户主动关闭）
 * - 「恢复默认」按钮：重置为 Alt+F
 *
 * v2.7.10：从 src/routes/Settings.tsx 拆出。所有 data-testid 完全保留：
 *   - settings-hotkey-section（Card）
 *   - hotkey-input（Input）
 *   - hotkey-record-btn / hotkey-cancel-record
 *   - hotkey-record-hint
 *   - hotkey-reset-btn
 *   - hotkey-enabled-switch
 *
 * 注意：实际生效需要重启应用（后端 lib.rs 启动时一次性注册快捷键）。
 * 这里只保存到 settings，patch() 调用 settings_update 命令。
 */
import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ListChecks } from "lucide-react";
import { cn } from "@/lib/cn";

interface Props {
  hotkey: string | null;
  onChange: (v: string | null) => void;
}

export function HotkeySection({ hotkey, onChange }: Props) {
  const [recording, setRecording] = useState(false);
  const displayValue = hotkey ?? "";

  /**
   * 把键盘事件转成 Tauri 快捷键格式字符串
   * 例：用户按 Alt+F → "Alt+F"
   * 例：用户按 Ctrl+Shift+A → "Ctrl+Shift+A"
   */
  const eventToHotkey = (e: KeyboardEvent): string | null => {
    const parts: string[] = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");
    if (e.metaKey) parts.push("Super");
    // 主键（排除单独按修饰键）
    const key = e.key;
    if (key && !["Control", "Alt", "Shift", "Meta", "OS"].includes(key)) {
      // 字母键
      if (key.length === 1) {
        parts.push(key.toUpperCase());
      } else {
        // 命名键：F1-F12 / Enter / Escape / Space / Tab 等
        if (key.startsWith("F") && /^F\d{1,2}$/.test(key)) {
          parts.push(key);
        } else {
          const named = {
            Enter: "Enter",
            Escape: "Escape",
            Space: "Space",
            Tab: "Tab",
            Backspace: "Backspace",
            Delete: "Delete",
          } as const;
          const mapped = (named as Record<string, string>)[key];
          if (mapped) parts.push(mapped);
        }
      }
    }
    // 必须有主键
    if (
      parts.length === 0 ||
      (parts.length === 1 && ["Ctrl", "Alt", "Shift", "Super"].includes(parts[0]))
    ) {
      return null;
    }
    return parts.join("+");
  };

  /** 录制模式：监听下一次 keydown */
  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      // ESC 取消录制
      if (e.key === "Escape") {
        setRecording(false);
        return;
      }
      const result = eventToHotkey(e);
      if (result) {
        onChange(result);
        setRecording(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recording, onChange]);

  return (
    <Card data-testid="settings-hotkey-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-primary" />
          快捷录入
        </CardTitle>
        <CardDescription>按快捷键随时弹出快速添加任务窗口（需重启生效）</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 快捷键显示 + 录制按钮 */}
        <div>
          <Label className="text-xs">全局快捷键</Label>
          <div className="mt-2 flex items-center gap-2">
            <Input
              value={displayValue}
              readOnly
              placeholder="未设置"
              className={cn("h-9 w-[200px] font-mono", recording && "ring-2 ring-primary")}
              data-testid="hotkey-input"
            />
            {recording ? (
              <Button
                size="sm"
                variant="default"
                onClick={() => setRecording(false)}
                data-testid="hotkey-cancel-record"
              >
                取消录制（ESC）
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setRecording(true)}
                data-testid="hotkey-record-btn"
              >
                录制
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onChange("Alt+F")}
              disabled={hotkey === "Alt+F"}
              data-testid="hotkey-reset-btn"
            >
              恢复默认
            </Button>
          </div>
          {recording && (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="hotkey-record-hint">
              请按下组合键…（按 ESC 取消）
            </p>
          )}
        </div>

        {/* 启用/禁用 开关 */}
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-xs">启用快捷键</Label>
            <p className="mt-1 text-[11px] text-muted-foreground">
              关闭后快捷键不响应（保存设置后重启生效）
            </p>
          </div>
          <Switch
            checked={hotkey !== null}
            onCheckedChange={(checked) => onChange(checked ? "Alt+F" : null)}
            data-testid="hotkey-enabled-switch"
          />
        </div>
      </CardContent>
    </Card>
  );
}
