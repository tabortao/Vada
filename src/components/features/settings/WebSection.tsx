/**
 * Web 访问设置（v2.35.1）
 *
 * **能力**：
 * 1. 局域网开关：开启后 Web 服务从 127.0.0.1:1422 切换为 0.0.0.0:1422（立即重启，无需重启应用）
 * 2. 访问地址展示 + 一键复制（本机地址；开启局域网后追加 http://<局域网 IP>:1422）
 * 3. 重置管理口令（至少 8 位；重置后所有已登录 Web 会话失效）
 *
 * 数据来自 IPC 命令 `web_config_get` / `web_config_set` / `web_password_set`，
 * 开关状态同时持久化到 `Settings.web.lan_enabled`。
 */
import { useEffect, useState } from "react";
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
import { Globe, Copy, Check, KeyRound, AlertTriangle, Smartphone } from "lucide-react";
import { call } from "@/lib/tauri";
import { errorMessage } from "@/lib/errors";
import type { WebConfigInfo } from "@/types/settings";

export function WebSection() {
  const [info, setInfo] = useState<WebConfigInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwdError, setPwdError] = useState("");
  const [pwdSaving, setPwdSaving] = useState(false);

  const load = async () => {
    try {
      setInfo(await call<WebConfigInfo>("web_config_get"));
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleLan = async (next: boolean) => {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await call<WebConfigInfo>("web_config_set", {
        lanEnabled: next,
      });
      setInfo(updated);
      setNotice(next ? "已开启局域网访问" : "已关闭局域网访问，仅本机可用");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setError("复制失败，请手动选择地址复制");
    }
  };

  const submitPassword = async () => {
    setPwdError("");
    if (password.length < 8) {
      setPwdError("管理口令至少 8 位");
      return;
    }
    if (password !== confirm) {
      setPwdError("两次输入的口令不一致");
      return;
    }
    setPwdSaving(true);
    try {
      const updated = await call<WebConfigInfo>("web_password_set", { password });
      setInfo(updated);
      setDialogOpen(false);
      setPassword("");
      setConfirm("");
      setNotice("管理口令已重置，其他设备需重新登录");
    } catch (err) {
      setPwdError(errorMessage(err));
    } finally {
      setPwdSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" />
            Web 访问
          </CardTitle>
          <CardDescription>
            手机 / 平板通过浏览器打开 Web 任务台，支持安装为 PWA。默认仅本机可访问。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
            <div>
              <div className="text-sm font-medium">允许局域网访问</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                开启后监听 0.0.0.0:{info?.port ?? 1422}，同一 Wi-Fi / 局域网设备可访问
              </div>
            </div>
            <Switch
              checked={!!info?.lan_enabled}
              disabled={loading || saving}
              onCheckedChange={toggleLan}
            />
          </div>

          {info?.lan_enabled && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>
                局域网内任何设备都能打开登录页，请使用足够强的管理口令，并避免在公共网络开启。
              </span>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">访问地址</Label>
            {(info?.urls ?? [`http://127.0.0.1:${info?.port ?? 1422}`]).map((url) => (
              <div
                key={url}
                className="flex items-center justify-between gap-2 rounded-md bg-secondary/60 px-3 py-2"
              >
                <code className="truncate text-sm">{url}</code>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => copy(url)}
                >
                  {copied === url ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> 已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> 复制
                    </>
                  )}
                </Button>
              </div>
            ))}
            {info?.lan_enabled && !info.lan_ip && (
              <p className="text-xs text-muted-foreground">
                未检测到局域网 IPv4 地址，请确认设备已连接网络。
              </p>
            )}
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium">
                <KeyRound className="h-4 w-4 text-muted-foreground" />
                管理口令
                <Badge variant={info?.password_set ? "secondary" : "outline"}>
                  {info?.password_set ? "已设置" : "未设置"}
                </Badge>
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                重置后所有已登录设备会退出，需要使用新口令重新登录
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPassword("");
                setConfirm("");
                setPwdError("");
                setDialogOpen(true);
              }}
            >
              重置口令
            </Button>
          </div>

          {notice && <p className="text-xs text-emerald-600 dark:text-emerald-400">{notice}</p>}
          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex items-start gap-2 rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
            <Smartphone className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>
              手机与电脑需在同一局域网；在手机浏览器打开地址后，可通过浏览器菜单「添加到主屏幕」安装。
            </span>
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>重置管理口令</DialogTitle>
            <DialogDescription>
              设置新的 Web 管理口令（至少 8 位）。保存后所有已登录设备需重新登录。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="web-new-password">新口令</Label>
              <Input
                id="web-new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 8 位"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="web-confirm-password">确认新口令</Label>
              <Input
                id="web-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="再次输入"
              />
            </div>
            {pwdError && <p className="text-xs text-destructive">{pwdError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={submitPassword} disabled={pwdSaving}>
              {pwdSaving ? "保存中…" : "保存"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
