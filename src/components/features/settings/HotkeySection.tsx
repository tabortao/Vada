/**
 * 快捷键设置卡片（v2.7.0 / T-1100 / v2.7.10 拆分 / v2.24.0 改版）
 *
 * 功能（v2.24.0：从单一快捷录入改为两块独立快捷键）：
 * 1. **快捷录入**（quickAddHotkey）：默认 Alt+F
 *    - 按下时弹 quick-add 子窗口（v2.7.0 起一直保留）
 * 2. **显示主窗口**（showWindowHotkey）：默认 Alt+V
 *    - 按下时唤起主窗口（show + unminimize + set_focus，v2.24.0 新增）
 *    - 主要用于"主窗口已最小化/隐藏"时一键唤回
 *
 * 每块独立：
 * - 显示当前快捷键字符串（Input 只读）
 * - 「录制」按钮：进入录制模式，捕获下一次 keydown → 转 Tauri 格式
 * - 「恢复默认」按钮：重置为对应默认值
 * - 「启用」开关：把 hotkey 设为 null（用户主动关闭）
 *
 * v2.7.10：从 src/routes/Settings.tsx 拆出。
 * v2.24.0：原「快捷录入」板块改名为「快捷键」，新增 show_window_hotkey 第二块 Card。
 * eventToHotkey 抽到模块级复用，useEffect 录制逻辑抽成 useHotkeyRecorder hook。
 *
 * 注意：实际生效需要重启应用（后端 lib.rs 启动时一次性注册所有全局快捷键）。
 * 这里只保存到 settings，patch() 调用 settings_update 命令。
 */
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Keyboard } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * 把键盘事件转成 Tauri 快捷键格式字符串
 * 例：用户按 Alt+F → "Alt+F"
 * 例：用户按 Ctrl+Shift+A → "Ctrl+Shift+A"
 * 仅有修饰键 / 解析失败 → null
 */
function eventToHotkey(e: KeyboardEvent): string | null {
  const parts: string[] = [];
  if (e.ctrlKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  if (e.metaKey) parts.push("Super");
  const key = e.key;
  if (key && !["Control", "Alt", "Shift", "Meta", "OS"].includes(key)) {
    if (key.length === 1) {
      parts.push(key.toUpperCase());
    } else {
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
  if (
    parts.length === 0 ||
    (parts.length === 1 && ["Ctrl", "Alt", "Shift", "Super"].includes(parts[0]))
  ) {
    return null;
  }
  return parts.join("+");
}

/**
 * 录制 hook：监听下一次 keydown → 解析后调 onResult
 * ESC 通过 onCancel 回调通知调用方退出录制
 */
function useHotkeyRecorder(
  recording: boolean,
  onResult: (h: string) => void,
  onCancel: () => void,
) {
  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        onCancel();
        return;
      }
      const result = eventToHotkey(e);
      if (result) onResult(result);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recording, onResult, onCancel]);
}

/** 单块快捷键子组件：输入框 + 录制 / 恢复默认 / 启用开关 */
interface HotkeyRowProps {
  testIdPrefix: string; // e.g. "hotkey-quick-add"
  label: string;
  hotkey: string | null;
  defaultHotkey: string;
  onChange: (v: string | null) => void;
  description?: string;
}

function HotkeyRow({
  testIdPrefix,
  label,
  hotkey,
  defaultHotkey,
  onChange,
  description,
}: HotkeyRowProps) {
  const [recording, setRecording] = useState(false);
  const displayValue = hotkey ?? "";
  useHotkeyRecorder(
    recording,
    (h) => {
      onChange(h);
      setRecording(false);
    },
    () => setRecording(false),
  );
  return (
    <div
      data-testid={`${testIdPrefix}-section`}
      className="rounded-md border border-border bg-card/50 p-3"
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-medium">{label}</div>
          {description && (
            <div className="mt-0.5 text-[11px] text-muted-foreground">{description}</div>
          )}
        </div>
        <Switch
          checked={hotkey !== null}
          onCheckedChange={(checked) => onChange(checked ? defaultHotkey : null)}
          data-testid={`${testIdPrefix}-enabled-switch`}
        />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Input
          value={displayValue}
          readOnly
          placeholder="未设置"
          className={cn("h-9 w-[200px] font-mono", recording && "ring-2 ring-primary")}
          data-testid={`${testIdPrefix}-input`}
        />
        {recording ? (
          <Button
            size="sm"
            variant="default"
            onClick={() => setRecording(false)}
            data-testid={`${testIdPrefix}-cancel-record`}
          >
            取消录制（ESC）
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRecording(true)}
            data-testid={`${testIdPrefix}-record-btn`}
          >
            录制
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange(defaultHotkey)}
          disabled={hotkey === defaultHotkey}
          data-testid={`${testIdPrefix}-reset-btn`}
        >
          恢复默认
        </Button>
      </div>
      {recording && (
        <p
          className="mt-2 text-xs text-muted-foreground"
          data-testid={`${testIdPrefix}-record-hint`}
        >
          请按下组合键…（按 ESC 取消）
        </p>
      )}
    </div>
  );
}

interface Props {
  /** 快捷录入快捷键（弹 quick-add 子窗口） */
  quickAddHotkey: string | null;
  onQuickAddChange: (v: string | null) => void;
  /** 显示主窗口快捷键（唤起主窗口） */
  showWindowHotkey: string | null;
  onShowWindowChange: (v: string | null) => void;
}

export function HotkeySection({
  quickAddHotkey,
  onQuickAddChange,
  showWindowHotkey,
  onShowWindowChange,
}: Props) {
  return (
    <Card data-testid="settings-hotkey-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-primary" />
          快捷键
        </CardTitle>
        <CardDescription>配置全局快捷键（修改后重启生效）</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* 1. 快捷录入（v2.7.0 / T-1100，原 Alt+F，保留） */}
        <HotkeyRow
          testIdPrefix="hotkey-quick-add"
          label="快捷录入"
          description="按快捷键弹出快速添加任务窗口"
          hotkey={quickAddHotkey}
          defaultHotkey="Alt+F"
          onChange={onQuickAddChange}
        />
        {/* 2. 显示主窗口（v2.24.0 新增，默认 Alt+V） */}
        <HotkeyRow
          testIdPrefix="hotkey-show-window"
          label="显示主窗口"
          description="主窗口最小化或隐藏时，按下快捷键唤回"
          hotkey={showWindowHotkey}
          defaultHotkey="Alt+V"
          onChange={onShowWindowChange}
        />
        <p className="mt-1 text-[11px] text-muted-foreground">
          提示：修改快捷键后需重启应用才能生效（后端在启动时一次性注册所有全局快捷键）。
        </p>
      </CardContent>
    </Card>
  );
}
