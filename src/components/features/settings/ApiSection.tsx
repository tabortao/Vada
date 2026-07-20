/**
 * API 接入设置卡片（v2.9.0：RESTful API 总开关 + Token 管理）
 *
 * **布局**：
 * 1. 总开关（启用 API 服务）
 * 2. 监听配置（端口 + 绑定地址）
 * 3. 服务状态指示（运行中 / 未启动 / 错误）
 * 4. Token 管理子卡片（生成 / 启用 / 禁用 / 删除）
 *
 * **写入流程**：
 * - onChange 触发上层 patch(settings) → settings_update 命令
 * - 配置变更后必须额外调 useRestartApiServer 重启服务（仅在 enabled/port/bind 变时）
 * - Token 增删改走专门的 IPC 命令（useCreateApiToken / useToggleApiToken / useDeleteApiToken）
 *
 * **安全提示**：
 * - 0.0.0.0 暴露局域网时显示警示
 * - Token 创建时一次性完整显示（带"我已保存"勾选确认）
 */
import { useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Plug,
  Plus,
  Trash2,
  Copy,
  Check,
  AlertTriangle,
  Power,
  RotateCw,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import type { ApiConfig, ApiToken } from "@/types/settings";
import {
  useCreateApiToken,
  useDeleteApiToken,
  useRestartApiServer,
  useToggleApiToken,
  maskToken,
} from "@/hooks/useApiTokens";

interface Props {
  api: ApiConfig;
  onChange: (api: ApiConfig) => void;
}

export function ApiSection({ api, onChange }: Props) {
  const createMutation = useCreateApiToken();
  const toggleMutation = useToggleApiToken();
  const deleteMutation = useDeleteApiToken();
  const restartMutation = useRestartApiServer();

  /** 新 Token 一次性展示弹窗（true 时显示弹窗） */
  const [revealedToken, setRevealedToken] = useState<ApiToken | null>(null);
  /** 新 Token 创建对话框（true 时显示输入名称弹窗） */
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [copied, setCopied] = useState(false);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [restartHint, setRestartHint] = useState<string | null>(null);
  const [restartError, setRestartError] = useState<string | null>(null);

  // 跟踪上一次成功提交的 enabled/port/bind，用于检测是否需要重启
  const lastAppliedRef = useRef({ enabled: api.enabled, port: api.port, bind: api.bind });
  const [needsRestart, setNeedsRestart] = useState(false);

  useEffect(() => {
    const last = lastAppliedRef.current;
    if (last.enabled !== api.enabled || last.port !== api.port || last.bind !== api.bind) {
      setNeedsRestart(true);
    } else {
      setNeedsRestart(false);
    }
  }, [api.enabled, api.port, api.bind]);

  async function handleCreate() {
    if (!newName.trim()) return;
    try {
      const token = await createMutation.mutateAsync(newName.trim());
      setRevealedToken(token);
      setCreating(false);
      setNewName("");
      setSavedConfirmed(false);
    } catch (err) {
      // 错误在弹窗内显示
      throw err;
    }
  }

  async function handleRestart() {
    setRestartHint(null);
    setRestartError(null);
    try {
      await restartMutation.mutateAsync();
      lastAppliedRef.current = { enabled: api.enabled, port: api.port, bind: api.bind };
      setNeedsRestart(false);
      setRestartHint(
        api.enabled
          ? `已重启，运行中 @ http://${api.bind}:${api.port}/api/v1/`
          : "已停止",
      );
    } catch (err) {
      setRestartError(err instanceof Error ? err.message : String(err));
    }
  }

  const serviceUrl = `http://${api.bind}:${api.port}`;

  return (
    <div className="space-y-4" data-testid="settings-api-section">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plug className="h-4 w-4 text-primary" />
            RESTful API 接入
          </CardTitle>
          <CardDescription>
            启用后可通过 Bearer Token 在本地 HTTP 服务中读写任务、项目、标签等数据
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 总开关 */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">启用 API 服务</div>
              <p className="text-xs text-muted-foreground">
                关闭后立即停止监听，下次开启需重新启动服务
              </p>
            </div>
            <Switch
              checked={api.enabled}
              onCheckedChange={(v) => onChange({ ...api, enabled: v })}
              data-testid="api-enabled-switch"
            />
          </div>

          <Separator />

          {/* 监听配置 */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="api-port" className="text-xs">
                端口
              </Label>
              <Input
                id="api-port"
                type="number"
                min={1024}
                max={65535}
                value={api.port}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1024 && n <= 65535) {
                    onChange({ ...api, port: n });
                  }
                }}
                disabled={!api.enabled}
                data-testid="api-port-input"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="api-bind" className="text-xs">
                绑定地址
              </Label>
              <select
                id="api-bind"
                value={api.bind}
                onChange={(e) => onChange({ ...api, bind: e.target.value })}
                disabled={!api.enabled}
                data-testid="api-bind-select"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
              >
                <option value="127.0.0.1">127.0.0.1（本机）</option>
                <option value="0.0.0.0">0.0.0.0（局域网）</option>
              </select>
            </div>
          </div>

          {api.bind === "0.0.0.0" && api.enabled && (
            <div
              className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300"
              data-testid="api-bind-warn"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>
                暴露在 0.0.0.0 后，同局域网任何设备都可通过 Token
                访问数据，请确保 Token 不外泄。
              </span>
            </div>
          )}

          {/* 服务状态指示 */}
          <div
            className="flex items-center justify-between rounded-md border border-border bg-secondary/30 px-3 py-2"
            data-testid="api-status"
          >
            <div className="flex items-center gap-2 text-xs">
              {api.enabled ? (
                needsRestart ? (
                  <>
                    <RotateCw className="h-3.5 w-3.5 text-amber-500" />
                    <span>配置已修改，待重启</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                    <span>运行中 @ {serviceUrl}/api/v1/</span>
                  </>
                )
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">未启动</span>
                </>
              )}
            </div>
            {needsRestart && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleRestart}
                disabled={restartMutation.isPending}
                data-testid="api-restart-btn"
              >
                <RotateCw className="h-3.5 w-3.5" />
                {restartMutation.isPending ? "重启中…" : "立即重启"}
              </Button>
            )}
          </div>

          {restartHint && (
            <div
              className="text-xs text-green-600 dark:text-green-400"
              data-testid="api-restart-hint"
            >
              ✅ {restartHint}
            </div>
          )}
          {restartError && (
            <div
              className="text-xs text-red-600 dark:text-red-400"
              data-testid="api-restart-error"
            >
              ❌ {restartError}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Token 管理子卡片 */}
      <Card data-testid="api-tokens-card">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Power className="h-4 w-4 text-primary" />
              API Token
            </span>
            <Button
              size="sm"
              onClick={() => setCreating(true)}
              disabled={!api.enabled}
              data-testid="api-token-create-btn"
            >
              <Plus className="h-3.5 w-3.5" />
              生成新 Token
            </Button>
          </CardTitle>
          <CardDescription>
            每个 Token 独立启用/禁用；创建时仅显示一次完整字符串，请立即保存
          </CardDescription>
        </CardHeader>
        <CardContent>
          {api.tokens.length === 0 ? (
            <div
              className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground"
              data-testid="api-tokens-empty"
            >
              暂无 Token。点击右上角「生成新 Token」创建第一个。
            </div>
          ) : (
            <div className="space-y-2" data-testid="api-tokens-list">
              {api.tokens.map((t) => (
                <TokenRow
                  key={t.id}
                  token={t}
                  onToggle={(enabled) =>
                    toggleMutation.mutate({ id: t.id, enabled })
                  }
                  onDelete={() => deleteMutation.mutate(t.id)}
                  toggling={toggleMutation.isPending}
                  deleting={deleteMutation.isPending}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 创建 Token 输入弹窗 */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent data-testid="api-create-dialog">
          <DialogHeader>
            <DialogTitle>生成新 API Token</DialogTitle>
            <DialogDescription>
              为 Token 起个名字（如「我的脚本」），便于日后识别
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="api-new-name">Token 名称</Label>
            <Input
              id="api-new-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="例如：我的脚本 / iOS 快捷指令"
              maxLength={64}
              data-testid="api-create-name-input"
            />
            {createMutation.error && (
              <div
                className="text-xs text-red-600 dark:text-red-400"
                data-testid="api-create-error"
              >
                ❌{" "}
                {createMutation.error instanceof Error
                  ? createMutation.error.message
                  : String(createMutation.error)}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreating(false)}>
              取消
            </Button>
            <Button
              onClick={handleCreate}
              disabled={!newName.trim() || createMutation.isPending}
              data-testid="api-create-submit-btn"
            >
              {createMutation.isPending ? "生成中…" : "生成"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 一次性完整 Token 展示弹窗 */}
      <Dialog
        open={!!revealedToken}
        onOpenChange={(open) => {
          if (!open) setRevealedToken(null);
        }}
      >
        <DialogContent data-testid="api-reveal-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              Token 已创建
            </DialogTitle>
            <DialogDescription>
              请立即复制并妥善保存。关闭此弹窗后将无法再次查看完整 Token。
            </DialogDescription>
          </DialogHeader>
          {revealedToken && (
            <div className="space-y-3">
              <div className="rounded-md border border-border bg-secondary/30 p-3">
                <div className="mb-1 text-xs text-muted-foreground">
                  {revealedToken.name}
                </div>
                <div
                  className="break-all font-mono text-sm"
                  data-testid="api-reveal-token"
                >
                  {revealedToken.token}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (revealedToken) {
                      await navigator.clipboard.writeText(revealedToken.token);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }
                  }}
                  data-testid="api-reveal-copy-btn"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      复制
                    </>
                  )}
                </Button>
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={savedConfirmed}
                  onChange={(e) => setSavedConfirmed(e.target.checked)}
                  data-testid="api-reveal-confirm-checkbox"
                />
                我已保存完整 Token
              </label>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRevealedToken(null)}
              disabled={!savedConfirmed}
              data-testid="api-reveal-close-btn"
            >
              我已保存，关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface TokenRowProps {
  token: ApiToken;
  onToggle: (enabled: boolean) => void;
  onDelete: () => void;
  toggling: boolean;
  deleting: boolean;
}

function TokenRow({ token, onToggle, onDelete, toggling, deleting }: TokenRowProps) {
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2"
      data-testid="api-token-row"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{token.name}</span>
          {token.enabled ? (
            <Badge variant="secondary" className="text-[10px]">
              启用
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px]">
              禁用
            </Badge>
          )}
        </div>
        <div
          className="truncate font-mono text-xs text-muted-foreground"
          data-testid="api-token-masked"
        >
          {maskToken(token.token)}
        </div>
        <div className="text-[10px] text-muted-foreground">
          创建于 {new Date(token.created_at).toLocaleString("zh-CN")}
          {token.last_used_at &&
            ` · 最后使用 ${new Date(token.last_used_at).toLocaleString("zh-CN")}`}
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <Switch
          checked={token.enabled}
          onCheckedChange={onToggle}
          disabled={toggling}
          data-testid="api-token-toggle"
        />
        <Button
          size="icon"
          variant="ghost"
          onClick={onDelete}
          disabled={deleting}
          className="h-8 w-8 text-red-500 hover:text-red-600"
          data-testid="api-token-delete-btn"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
