/**
 * AI 配置设置卡片（v2.7.10 拆分 + 移除 AI 隐私模式）
 *
 * - 供应商列表：每行显示色点 + 名称 + 激活徽章 + 启用 Switch + 设为激活按钮 + 删除
 * - 新增供应商：名称 / 模型 / Base URL / API Key（带显示/隐藏切换）
 * - 测试连接：调 ai_test_connection 命令
 *
 * v2.7.10 变更：
 * 1. 从 src/routes/Settings.tsx 拆出独立文件
 * 2. **移除「AI 隐私模式」开关**（用户要求）
 * 3. onChange 签名简化：`(providers, activeAi) => void`（去掉 privacyMode 参数）
 * 4. 数据库字段 ai_privacy_mode 保留以兼容老用户
 *
 * 文件内拆 3 个子组件（不 export）：
 * - AISection（主壳）
 * - AIProviderItem（单供应商渲染）
 * - AIAddProviderForm（新增供应商表单）
 */
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sparkles,
  Plus,
  Trash2,
  RefreshCw,
  Circle,
  Eye,
  EyeOff,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { call } from "@/lib/tauri";

export type AiProviderRow = {
  name: string;
  base_url: string;
  api_key: string;
  model: string;
  enabled: boolean;
};

interface Props {
  providers: AiProviderRow[];
  activeAi: string | null;
  /**
   * v2.7.10 变更：去掉第 3 个 privacyMode 参数（AI 隐私模式 UI 已移除）。
   * 数据库 ai_privacy_mode 字段保留，由后端独立处理。
   */
  onChange: (providers: AiProviderRow[], activeAi: string | null) => void;
}

export function AISection({ providers, activeAi, onChange }: Props) {
  const [adding, setAdding] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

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

  function addProvider(newProvider: AiProviderRow) {
    if (providers.some((p) => p.name === newProvider.name)) return;
    const newList = [...providers, newProvider];
    const newActive = activeAi ?? newProvider.name;
    onChange(newList, newActive);
  }

  function removeProvider(name: string) {
    const newList = providers.filter((p) => p.name !== name);
    const newActive = activeAi === name ? newList[0]?.name ?? null : activeAi;
    onChange(newList, newActive);
  }

  function setActive(name: string) {
    onChange(providers, name);
  }

  function toggleProvider(name: string, enabled: boolean) {
    const newList = providers.map((p) => (p.name === name ? { ...p, enabled } : p));
    onChange(newList, activeAi);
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
            <AIProviderItem
              key={p.name}
              provider={p}
              isActive={activeAi === p.name}
              onSetActive={() => setActive(p.name)}
              onToggle={(enabled) => toggleProvider(p.name, enabled)}
              onRemove={() => removeProvider(p.name)}
            />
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
          <AIAddProviderForm
            onSubmit={(p) => {
              addProvider(p);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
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
          </div>
          {testResult && (
            <div className="rounded-md border border-border bg-secondary/30 p-2 text-xs">
              {testResult}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** 单个供应商行（含激活徽章、启用 Switch、设为激活、删除） */
function AIProviderItem({
  provider,
  isActive,
  onSetActive,
  onToggle,
  onRemove,
}: {
  provider: AiProviderRow;
  isActive: boolean;
  onSetActive: () => void;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
}) {
  return (
    <div
      className={cn(
        "rounded-md border p-3 text-sm transition-colors",
        isActive ? "border-primary/50 bg-primary/5" : "border-border bg-card"
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Circle
            className={cn(
              "h-2.5 w-2.5",
              provider.enabled ? "fill-success text-success" : "fill-muted text-muted"
            )}
          />
          <span className="font-medium">{provider.name}</span>
          {isActive && (
            <Badge variant="default" className="text-[10px]">
              激活
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Switch checked={provider.enabled} onCheckedChange={onToggle} />
          {!isActive && provider.enabled && (
            <Button size="sm" variant="outline" onClick={onSetActive}>
              设为激活
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={onRemove}
            title="删除"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        <div className="truncate">
          <span className="text-foreground/70">base_url:</span>{" "}
          <span className="text-mono">{provider.base_url}</span>
        </div>
        <div className="truncate">
          <span className="text-foreground/70">model:</span>{" "}
          <span className="text-mono">{provider.model}</span>
        </div>
      </div>
    </div>
  );
}

/** 新增供应商表单（draft 状态在内部维护） */
function AIAddProviderForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (p: AiProviderRow) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<AiProviderRow>({
    name: "",
    base_url: "https://api.openai.com/v1",
    api_key: "",
    model: "gpt-4o-mini",
    enabled: true,
  });
  const [showKey, setShowKey] = useState(false);

  const canSubmit =
    draft.name.trim() !== "" &&
    draft.api_key.trim() !== "" &&
    draft.base_url.trim() !== "";

  return (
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
        <Button size="sm" variant="ghost" onClick={onCancel}>
          取消
        </Button>
        <Button size="sm" onClick={() => onSubmit(draft)} disabled={!canSubmit}>
          保存
        </Button>
      </div>
    </div>
  );
}
