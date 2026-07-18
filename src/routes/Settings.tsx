import { useState, useEffect, useMemo } from "react";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { useTaskStatuses } from "@/hooks/useTaskStatuses";
import { call } from "@/lib/tauri";
import { useUIStore } from "@/stores/ui";
import { TopBar } from "@/components/layout/TopBar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  FolderOpen,
  RefreshCw,
  Plus,
  Trash2,
  Check,
  Sparkles,
  Folder,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Info,
  Power,
  Circle,
  Timer,
  Minus,
  Hourglass,
  FolderSearch,
  ListChecks,
  Settings2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { utilOpen } from "@/lib/system";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { BackupPanel } from "@/components/features/backup/BackupPanel";
import { StatusManageDialog } from "@/components/features/tasks/StatusManageDialog";

const ACCENT_PRESETS = [
  { name: "蓝紫", value: "#5B5BD6" },
  { name: "橙黄", value: "#F59E0B" },
  { name: "薄荷绿", value: "#10B981" },
  { name: "珊瑚红", value: "#F87171" },
];

interface Placeholder {
  key: string;
  label: string;
  category: string;
}

export function Settings() {
  const { data: settings, isLoading } = useSettings();
  const update = useUpdateSettings();
  const { theme, setTheme } = useUIStore();

  if (isLoading || !settings) {
    return (
      <>
        <TopBar title="设置" />
        <div className="flex-1 p-6 text-sm text-muted-foreground">加载设置…</div>
      </>
    );
  }

  async function patch(partial: Partial<typeof settings>) {
    if (!settings) return;
    await update.mutateAsync({ ...settings, ...partial });
  }

  return (
    <>
      <TopBar title="设置" subtitle="个性化 Vada 的行为与外观" />
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-3xl space-y-4 p-6">
          {/* 数据目录 */}
          <DataDirSection
            dataDir={settings.data_dir ?? ""}
            backupDir={settings.backup_dir ?? null}
            onDataDirChange={(v) => patch({ data_dir: v })}
            onBackupDirChange={(v) => patch({ backup_dir: v })}
          />

          {/* AI 配置 */}
          <AISection
            providers={settings.ai_providers}
            activeAi={settings.active_ai}
            privacyMode={settings.ai_privacy_mode}
            onChange={(providers, activeAi, privacyMode) =>
              patch({
                ai_providers: providers,
                active_ai: activeAi,
                ai_privacy_mode: privacyMode,
              })
            }
          />

          {/* 专注计时 */}
          <FocusSection
            pomodoroMinutes={settings.pomodoro_default_minutes}
            onChange={(v) => patch({ pomodoro_default_minutes: v })}
          />

          {/* 任务状态字典（T-1071，v2.6.20）：自定义增删改、颜色、图标 */}
          <TaskStatusSection />

          {/* v2.7.0 / T-1100：快捷录入全局快捷键 */}
          <HotkeySection
            hotkey={settings.quick_add_hotkey ?? "Alt+F"}
            onChange={(v) => patch({ quick_add_hotkey: v })}
          />

          {/* 主题与外观 */}
          <AppearanceSection
            theme={theme}
            onThemeChange={setTheme}
            accentColor={settings.accent_color}
            onAccentChange={(v) => patch({ accent_color: v })}
          />

          {/* 通知 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Power className="h-4 w-4 text-primary" />
                通知与提醒
              </CardTitle>
              <CardDescription>任务到期、复盘提醒等桌面通知</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">启用桌面通知</div>
                  <p className="text-xs text-muted-foreground">
                    关闭后将通过应用内提示展示，不弹系统通知
                  </p>
                </div>
                <Switch
                  checked={settings.notification_enabled}
                  onCheckedChange={(v) => patch({ notification_enabled: v })}
                />
              </div>
            </CardContent>
          </Card>

          {/* 占位符说明 */}
          <PlaceholderSection />

          {/* 备份与危险区（占位） */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Folder className="h-4 w-4 text-muted-foreground" />
                备份与恢复
              </CardTitle>
              <CardDescription>计划于 M4 阶段实现</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                将支持一键备份（数据库 + 存档根目录打包 ZIP）、自动备份、ZIP 恢复、与 OneDrive / 坚果云等同步盘协同。
              </p>
            </CardContent>
          </Card>
        </div>
      </ScrollArea>
    </>
  );
}

// ===== 子组件 =====

/**
 * 任务状态管理卡片（T-1071，v2.6.20）
 *
 * - 列出所有 task_statuses
 * - 点「管理」按钮 → 打开 StatusManageDialog
 * - 每行预览：色点 + emoji/lucide + label + kind 标签
 */
function TaskStatusSection() {
  const [open, setOpen] = useState(false);
  const { data: statuses = [] } = useTaskStatuses();
  const sorted = useMemo(
    () => statuses.slice().sort((a, b) => a.sort_order - b.sort_order),
    [statuses],
  );

  return (
    <Card data-testid="settings-task-status-section">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-primary" />
          任务状态
        </CardTitle>
        <CardDescription>
          自定义任务的状态名称、图标、颜色与类型（进行中 / 已完成 / 已取消）
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-2">
          {sorted.length === 0 ? (
            <span className="text-xs text-muted-foreground">加载中…</span>
          ) : (
            sorted.map((s) => {
              const emoji = s.icon && !s.icon.startsWith("lucide:") ? s.icon : null;
              return (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs"
                  data-testid={`settings-status-preview-${s.value}`}
                >
                  {emoji ? (
                    <span className="text-sm leading-none">{emoji}</span>
                  ) : (
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: s.color }}
                    />
                  )}
                  <span className="font-medium">{s.label}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">({s.value})</span>
                </span>
              );
            })
          )}
          <div className="ml-auto">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOpen(true)}
              data-testid="settings-task-status-manage"
            >
              <Settings2 className="mr-1 h-3.5 w-3.5" />
              管理
            </Button>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          系统内置 5 个默认状态（进行中 / 短期 / 长期 / 已完成 / 已取消），可改显示名 / 颜色 / 图标，不可删除。
          可添加自定义状态作为子类（例如「阻塞」「等待中」等）。
        </p>
      </CardContent>
      <StatusManageDialog open={open} onOpenChange={setOpen} />
    </Card>
  );
}

function DataDirSection({
  dataDir,
  backupDir,
  onDataDirChange,
  onBackupDirChange,
}: {
  dataDir: string;
  backupDir: string | null;
  onDataDirChange: (v: string) => void;
  onBackupDirChange: (v: string | null) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Folder className="h-4 w-4 text-primary" />
          数据目录
        </CardTitle>
        <CardDescription>数据库与项目存档根目录</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* 数据目录：input 只读 + 文件夹图标按钮（v1.5.0：直接选择 + 自动保存） */}
        <div className="flex items-center gap-2">
          <Input
            value={dataDir}
            readOnly
            className="text-mono text-xs"
            data-testid="settings-data-dir-input"
          />
          {/* 选择新数据目录（自动保存） */}
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                const picked = await openDialog({ directory: true, multiple: false });
                if (typeof picked === "string" && picked && picked !== dataDir) {
                  await onDataDirChange(picked);
                }
              } catch {
                // ignore
              }
            }}
            title="选择数据目录（自动保存）"
            data-testid="settings-data-dir-pick"
          >
            <FolderSearch className="h-3.5 w-3.5" />
          </Button>
          {/* 在文件管理器中打开当前数据目录（后端 util_open，绕过 plugin-shell 本地路径 scope 限制） */}
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              if (dataDir) await utilOpen(dataDir);
            }}
            title="在文件管理器中打开数据目录"
            data-testid="settings-data-dir-open"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          点击文件夹图标选择新的数据目录，选择后自动保存。修改路径后建议重启应用以确保所有模块使用新位置，已有项目文件夹不会被自动迁移。
        </p>
        <Separator className="my-3" />
        <BackupPanel
          dataDir={dataDir}
          backupDirOverride={backupDir}
          onBackupDirChange={onBackupDirChange}
          onOpenBackupsDir={async (p) => {
            await utilOpen(p);
          }}
        />
      </CardContent>
    </Card>
  );
}

type AiProviderRow = {
  name: string;
  base_url: string;
  api_key: string;
  model: string;
  enabled: boolean;
};

function AISection({
  providers,
  activeAi,
  privacyMode,
  onChange,
}: {
  providers: AiProviderRow[];
  activeAi: string | null;
  privacyMode: boolean;
  onChange: (
    providers: AiProviderRow[],
    activeAi: string | null,
    privacyMode: boolean
  ) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: "",
    base_url: "https://api.openai.com/v1",
    api_key: "",
    model: "gpt-4o-mini",
    enabled: true,
  });
  const [showKey, setShowKey] = useState(false);

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const resp = await call<{ reply: string; model: string; provider: string }>(
        "ai_test_connection"
      );
      setTestResult(`✅ 连接成功 · ${resp.provider} · ${resp.model} · ${resp.reply.slice(0, 60)}`);
    } catch (err) {
      setTestResult(`❌ ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTesting(false);
    }
  }

  function addProvider() {
    if (!draft.name.trim() || !draft.api_key.trim() || !draft.base_url.trim()) return;
    if (providers.some((p) => p.name === draft.name.trim())) return;
    const newList = [...providers, { ...draft, name: draft.name.trim() }];
    const newActive = activeAi ?? draft.name.trim();
    onChange(newList, newActive, privacyMode);
    setDraft({
      name: "",
      base_url: "https://api.openai.com/v1",
      api_key: "",
      model: "gpt-4o-mini",
      enabled: true,
    });
    setAdding(false);
  }

  function removeProvider(name: string) {
    const newList = providers.filter((p) => p.name !== name);
    const newActive = activeAi === name ? newList[0]?.name ?? null : activeAi;
    onChange(newList, newActive, privacyMode);
  }

  function setActive(name: string) {
    onChange(providers, name, privacyMode);
  }

  function toggleProvider(name: string, enabled: boolean) {
    const newList = providers.map((p) => (p.name === name ? { ...p, enabled } : p));
    onChange(newList, activeAi, privacyMode);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          AI 配置
        </CardTitle>
        <CardDescription>支持任意 OpenAI 兼容协议的云端模型</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 供应商列表 */}
        <div className="space-y-2">
          {providers.length === 0 && !adding && (
            <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              尚未配置 AI 供应商。点击下方「新增供应商」开始。
            </div>
          )}
          {providers.map((p) => (
            <div
              key={p.name}
              className={cn(
                "rounded-md border p-3 text-sm transition-colors",
                activeAi === p.name
                  ? "border-primary/50 bg-primary/5"
                  : "border-border bg-card"
              )}
            >
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Circle
                    className={cn(
                      "h-2.5 w-2.5",
                      p.enabled ? "fill-success text-success" : "fill-muted text-muted"
                    )}
                  />
                  <span className="font-medium">{p.name}</span>
                  {activeAi === p.name && (
                    <Badge variant="default" className="text-[10px]">
                      激活
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Switch
                    checked={p.enabled}
                    onCheckedChange={(v) => toggleProvider(p.name, v)}
                  />
                  {activeAi !== p.name && p.enabled && (
                    <Button size="sm" variant="outline" onClick={() => setActive(p.name)}>
                      设为激活
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    onClick={() => removeProvider(p.name)}
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                <div className="truncate">
                  <span className="text-foreground/70">base_url:</span>{" "}
                  <span className="text-mono">{p.base_url}</span>
                </div>
                <div className="truncate">
                  <span className="text-foreground/70">model:</span>{" "}
                  <span className="text-mono">{p.model}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* 新增按钮 */}
        {!adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            新增供应商
          </Button>
        )}

        {/* 新增表单 */}
        {adding && (
          <div className="space-y-2 rounded-md border border-border bg-secondary/30 p-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">名称</Label>
                <Input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="OpenAI / DeepSeek / 通义千问…"
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-xs">模型</Label>
                <Input
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  placeholder="gpt-4o-mini / deepseek-chat…"
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">Base URL</Label>
              <Input
                value={draft.base_url}
                onChange={(e) => setDraft({ ...draft, base_url: e.target.value })}
                placeholder="https://api.openai.com/v1"
                className="h-8 text-mono text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">API Key</Label>
              <div className="flex gap-1">
                <Input
                  type={showKey ? "text" : "password"}
                  value={draft.api_key}
                  onChange={(e) => setDraft({ ...draft, api_key: e.target.value })}
                  placeholder="sk-…"
                  className="h-8 text-mono text-xs"
                />
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => setShowKey(!showKey)}
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
                取消
              </Button>
              <Button size="sm" onClick={addProvider}>
                保存
              </Button>
            </div>
          </div>
        )}

        <Separator />

        {/* 测试连接 */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={test} disabled={testing || !activeAi}>
              {testing ? (
                <RefreshCw className="mr-1 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="mr-1 h-3.5 w-3.5" />
              )}
              测试连接
            </Button>
            <span className="text-[11px] text-muted-foreground">
              使用当前激活的供应商发送一次「连接测试」请求
            </span>
          </div>
          {testResult && (
            <div className="rounded-md border border-border bg-secondary/30 p-2 text-xs">
              {testResult}
            </div>
          )}
        </div>

        <Separator />

        {/* 隐私模式 */}
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium">AI 隐私模式</div>
            <p className="text-xs text-muted-foreground">
              启用后所有云端 AI 调用将被阻止，仅依赖本地规则（M2+ 提供降级实现）
            </p>
          </div>
          <Switch
            checked={privacyMode}
            onCheckedChange={(v) => onChange(providers, activeAi, v)}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function FocusSection({
  pomodoroMinutes,
  onChange,
}: {
  pomodoroMinutes: number;
  onChange: (v: number) => void;
}) {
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
        {/* 番茄钟默认时长 */}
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

function AppearanceSection({
  theme,
  onThemeChange,
  accentColor,
  onAccentChange,
}: {
  theme: "light" | "dark" | "system";
  onThemeChange: (t: "light" | "dark" | "system") => void;
  accentColor: string;
  onAccentChange: (v: string) => void;
}) {
  function applyAccent(hex: string) {
    onAccentChange(hex);
    // 动态写 CSS 变量
    const root = document.documentElement;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2 / 255;
    const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1)) / 255;
    const h =
      max === min
        ? 0
        : max === r
        ? ((g - b) / (max - min)) % 6
        : max === g
        ? (b - r) / (max - min) + 2
        : (r - g) / (max - min) + 4;
    const H = ((h * 60 + 360) % 360) | 0;
    const S = (s * 100) | 0;
    const L = (l * 100) | 0;
    root.style.setProperty("--primary", `${H} ${S}% ${L}%`);
    root.style.setProperty("--ring", `${H} ${S}% ${L}%`);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          主题与外观
        </CardTitle>
        <CardDescription>调整 Vada 的视觉风格</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-xs">主题</Label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(["light", "dark", "system"] as const).map((t) => (
              <button
                key={t}
                onClick={() => onThemeChange(t)}
                className={cn(
                  "rounded-md border px-3 py-2 text-xs transition-colors",
                  theme === t
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card hover:bg-secondary"
                )}
              >
                {t === "light" ? "浅色" : t === "dark" ? "深色" : "跟随系统"}
              </button>
            ))}
          </div>
        </div>
        <Separator />
        <div>
          <Label className="text-xs">主色</Label>
          <div className="mt-2 flex items-center gap-2">
            {ACCENT_PRESETS.map((p) => (
              <button
                key={p.value}
                onClick={() => applyAccent(p.value)}
                title={p.name}
                className={cn(
                  "h-8 w-8 rounded-md border-2 transition-all",
                  accentColor === p.value
                    ? "border-foreground scale-110"
                    : "border-transparent hover:scale-105"
                )}
                style={{ background: p.value }}
              />
            ))}
            <div className="ml-2 flex items-center gap-1">
              <Input
                value={accentColor}
                onChange={(e) => applyAccent(e.target.value)}
                placeholder="#5B5BD6"
                className="h-8 w-28 text-mono text-xs"
                maxLength={7}
              />
            </div>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            当前主色将实时应用到主按钮、激活状态、聚焦环等元素
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * v2.7.0 / T-1100：快捷录入全局快捷键设置卡片
 *
 * 功能：
 * - 显示当前快捷键字符串（Input 只读）
 * - 「录制」按钮：点击进入录制模式，捕获下一个 keydown → 转 Tauri 格式
 * - 「禁用」开关：把 hotkey 设为 null（用户主动关闭）
 * - 「恢复默认」按钮：重置为 Alt+F
 *
 * 注意：实际生效需要重启应用（后端 lib.rs 启动时一次性注册快捷键）。
 * 这里只保存到 settings，patch() 调用 settings_update 命令。
 */
function HotkeySection({
  hotkey,
  onChange,
}: {
  hotkey: string | null;
  onChange: (v: string | null) => void;
}) {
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

function PlaceholderSection() {
  const [open, setOpen] = useState(false);
  const [placeholders, setPlaceholders] = useState<Placeholder[] | null>(null);

  useEffect(() => {
    if (open && !placeholders) {
      call<Placeholder[]>("ai_placeholders_list")
        .then(setPlaceholders)
        .catch(() => setPlaceholders([]));
    }
  }, [open, placeholders]);

  // 按 category 分组
  const grouped = (placeholders ?? []).reduce<Record<string, Placeholder[]>>((acc, p) => {
    (acc[p.category] ??= []).push(p);
    return acc;
  }, {});

  return (
    <Card>
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between p-4 text-left"
      >
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-muted-foreground" />
          <div>
            <div className="text-sm font-semibold">报告占位符说明</div>
            <div className="text-xs text-muted-foreground">
              M4 周报/月报生成时支持的双花括号占位符
            </div>
          </div>
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        )}
      </button>
      {open && (
        <CardContent className="space-y-3 pt-0">
          {!placeholders && (
            <div className="text-xs text-muted-foreground">加载中…</div>
          )}
          {placeholders && placeholders.length === 0 && (
            <div className="text-xs text-muted-foreground">暂无占位符</div>
          )}
          {Object.entries(grouped).map(([cat, list]) => (
            <div key={cat}>
              <div className="mb-1 text-xs font-medium text-foreground/80">{cat}</div>
              <div className="flex flex-wrap gap-1.5">
                {list.map((p) => (
                  <Badge key={p.key} variant="outline" className="text-mono text-[10px]">
                    {p.label}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      )}
    </Card>
  );
}
