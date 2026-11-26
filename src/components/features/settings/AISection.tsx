/**
 * AI 配置设置卡片（v2.7.10 拆分 + 移除 AI 隐私模式 / v2.8.1 增加编辑 + 密钥查看）
 *
 * - 供应商列表：每行显示色点 + 名称 + 激活徽章 + 启用 Switch + 显示密钥 + 设为激活 + 编辑 + 删除
 * - 新增供应商：名称 / 模型 / Base URL / API Key（带显示/隐藏切换）
 * - 测试连接：调 ai_test_connection 命令
 *
 * **v2.7.10 变更**：
 * 1. 从 src/routes/Settings.tsx 拆出独立文件
 * 2. 移除「AI 隐私模式」开关（用户要求）
 * 3. onChange 签名简化：`(providers, activeAi) => void`（去掉 privacyMode 参数）
 * 4. 数据库字段 ai_privacy_mode 保留以兼容老用户
 *
 * **v2.8.1 变更**：
 * 1. **可编辑**：每个供应商支持「编辑」按钮，进入编辑模式后可修改 base_url / model / api_key / enabled
 *    - 编辑模式下可重新输入 API Key（覆盖原值）
 *    - 名称（name）作为主键，编辑模式不允许改 name
 * 2. **API Key 可查看**：每个供应商行右侧支持「显示/隐藏」API Key 按钮（眼睛图标）
 *    - 默认隐藏；点击切换显示/隐藏
 *    - 编辑表单内同样提供「显示/隐藏」切换
 * 3. 内部拆分出通用 `AIProviderForm` 组件，同时支持「新增」与「编辑」两种 mode
 *
 * 文件内拆 4 个子组件（不 export）：
 * - AISection（主壳）
 * - AIProviderItem（单供应商渲染，含显示密钥 + 编辑按钮）
 * - AIProviderForm（通用表单，mode: "add" | "edit"）
 */
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { errorMessage } from "@/lib/errors";
import {
  Sparkles,
  Plus,
  Trash2,
  RefreshCw,
  Circle,
  Eye,
  EyeOff,
  Pencil,
  X,
  Check,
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
   *
   * v2.8.1 变更：providers 数组中可能含编辑后的同名条目，调用方整体覆盖即可。
   */
  onChange: (providers: AiProviderRow[], activeAi: string | null) => void;
}

export function AISection({ providers, activeAi, onChange }: Props) {
  const [adding, setAdding] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  // v2.8.1：当前正在编辑的供应商名称（null 表示无）
  const [editingName, setEditingName] = useState<string | null>(null);

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const resp = await call<{ reply: string; model: string; provider: string }>(
        "ai_test_connection"
      );
      setTestResult(`✅ 连接成功 · ${resp.provider} · ${resp.model} · ${resp.reply.slice(0, 60)}`);
    } catch (err) {
      setTestResult(`❌ ${errorMessage(err)}`);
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

  /** v2.8.1：编辑已有供应商（按 name 匹配，name 不允许改） */
  function updateProvider(name: string, patch: Partial<AiProviderRow>) {
    const newList = providers.map((p) => (p.name === name ? { ...p, ...patch } : p));
    onChange(newList, activeAi);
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

  const editingProvider = editingName
    ? providers.find((p) => p.name === editingName) ?? null
    : null;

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
              isEditing={editingName === p.name}
              onSetActive={() => setActive(p.name)}
              onToggle={(enabled) => toggleProvider(p.name, enabled)}
              onEdit={() => setEditingName(p.name)}
              onCancelEdit={() => setEditingName(null)}
              onSaveEdit={(patch) => {
                updateProvider(p.name, patch);
                setEditingName(null);
              }}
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
          <AIProviderForm
            mode="add"
            existingNames={providers.map((p) => p.name)}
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

/**
 * 单个供应商行（含激活徽章、启用 Switch、显示密钥、设为激活、编辑、删除）
 *
 * v2.8.1：
 * - 右侧新增「显示/隐藏 API Key」按钮（眼睛图标，密码样式渲染）
 * - 右侧新增「编辑」按钮（铅笔图标）
 * - isEditing=true 时展开 AIProviderForm；否则显示静态字段
 */
function AIProviderItem({
  provider,
  isActive,
  isEditing,
  onSetActive,
  onToggle,
  onEdit,
  onCancelEdit,
  onSaveEdit,
  onRemove,
}: {
  provider: AiProviderRow;
  isActive: boolean;
  isEditing: boolean;
  onSetActive: () => void;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  /**
   * v2.8.1：编辑模式提交。
   * - 父组件收到的 AiProviderRow 会做「API Key 留空 → 保留原值」处理（合并 patch）
   */
  onSaveEdit: (patch: Partial<AiProviderRow>) => void;
  onRemove: () => void;
}) {
  // v2.8.1：API Key 显示/隐藏状态（每个 item 独立）
  const [showKey, setShowKey] = useState(false);

  return (
    <div
      className={cn(
        "rounded-md border p-3 text-sm transition-colors",
        isActive ? "border-primary/50 bg-primary/5" : "border-border bg-card"
      )}
      data-testid={`ai-provider-${provider.name}`}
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
          <Switch
            checked={provider.enabled}
            onCheckedChange={onToggle}
            data-testid={`ai-provider-toggle-${provider.name}`}
          />
          {!isActive && provider.enabled && (
            <Button
              size="sm"
              variant="outline"
              onClick={onSetActive}
              data-testid={`ai-provider-activate-${provider.name}`}
            >
              设为激活
            </Button>
          )}
          {/* v2.8.1：编辑按钮（仅非编辑态显示） */}
          {!isEditing && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={onEdit}
              title="编辑"
              data-testid={`ai-provider-edit-${provider.name}`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={onRemove}
            title="删除"
            data-testid={`ai-provider-remove-${provider.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* v2.8.1：API Key 单独一行（带显示/隐藏切换），结构化展示密钥 */}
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
      <div
        className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground"
        data-testid={`ai-provider-key-row-${provider.name}`}
      >
        <span className="text-foreground/70 shrink-0">api_key:</span>
        <span
          className="text-mono flex-1 truncate"
          data-testid={`ai-provider-key-${provider.name}`}
        >
          {showKey
            ? provider.api_key || <span className="text-muted-foreground/60">（未设置）</span>
            : provider.api_key
              ? "•".repeat(Math.min(provider.api_key.length, 16))
              : "（未设置）"}
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6"
          onClick={() => setShowKey(!showKey)}
          title={showKey ? "隐藏 API Key" : "显示 API Key"}
          data-testid={`ai-provider-key-toggle-${provider.name}`}
        >
          {showKey ? (
            <EyeOff className="h-3 w-3" />
          ) : (
            <Eye className="h-3 w-3" />
          )}
        </Button>
      </div>

      {/* v2.8.1：编辑模式展开表单（占用整个 Card 底部） */}
      {isEditing && (
        <div className="mt-2 border-t border-border pt-2">
          <AIProviderForm
            mode="edit"
            initial={provider}
            onSubmit={(next) => {
              // v2.8.1：API Key 留空 → 保留原值
              const patch: Partial<AiProviderRow> = {
                base_url: next.base_url,
                model: next.model,
                enabled: next.enabled,
                api_key: next.api_key.trim() === "" ? provider.api_key : next.api_key,
              };
              onSaveEdit(patch);
            }}
            onCancel={onCancelEdit}
          />
        </div>
      )}
    </div>
  );
}

/**
 * 通用 AI 供应商表单（v2.8.1 统一新增 / 编辑）
 *
 * - `mode="add"`：空白表单，需要填写 name；会校验重名（existingNames）
 * - `mode="edit"`：预填 initial，name 字段禁用（name 是主键）
 *   - API Key 留空时保留原值（在 onSubmit 前由 AIProviderItem 做处理）
 */
function AIProviderForm({
  mode,
  initial,
  existingNames,
  onSubmit,
  onCancel,
}: {
  mode: "add" | "edit";
  initial?: AiProviderRow;
  /** 仅新增模式需要：用于校验重名 */
  existingNames?: string[];
  onSubmit: (p: AiProviderRow) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<AiProviderRow>(
    initial ?? {
      name: "",
      base_url: "https://api.openai.com/v1",
      api_key: "",
      model: "gpt-4o-mini",
      enabled: true,
    }
  );
  const [showKey, setShowKey] = useState(false);

  const namesList: string[] = Array.isArray(existingNames)
    ? existingNames
    : [];
  const isNameDuplicate = namesList.includes(draft.name.trim());
  const canSubmit =
    draft.name.trim() !== "" &&
    draft.api_key.trim() !== "" &&
    draft.base_url.trim() !== "" &&
    !(mode === "add" && isNameDuplicate);

  return (
    <div
      className="space-y-2 rounded-md border border-border bg-secondary/30 p-3"
      data-testid={`ai-provider-form-${mode}`}
    >
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-xs">名称</Label>
          <Input
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="OpenAI / DeepSeek / 通义千问…"
            className="h-8 text-xs"
            disabled={mode === "edit"}
            data-testid={`ai-provider-form-name-${mode}`}
          />
          {mode === "add" && isNameDuplicate && (
            <p className="mt-1 text-[10px] text-destructive" data-testid="ai-provider-form-name-error">
              已存在同名供应商
            </p>
          )}
        </div>
        <div>
          <Label className="text-xs">模型</Label>
          <Input
            value={draft.model}
            onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            placeholder="gpt-4o-mini / deepseek-chat…"
            className="h-8 text-xs"
            data-testid={`ai-provider-form-model-${mode}`}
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
          data-testid={`ai-provider-form-baseurl-${mode}`}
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
            data-testid={`ai-provider-form-apikey-${mode}`}
          />
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => setShowKey(!showKey)}
            title={showKey ? "隐藏" : "显示"}
            data-testid={`ai-provider-form-apikey-toggle-${mode}`}
          >
            {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </Button>
        </div>
        {mode === "edit" && (
          <p className="mt-1 text-[10px] text-muted-foreground">
            留空则保留原 Key；输入新值则覆盖
          </p>
        )}
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Switch
            checked={draft.enabled}
            onCheckedChange={(checked) => setDraft({ ...draft, enabled: checked })}
            data-testid={`ai-provider-form-enabled-${mode}`}
          />
          <span className="text-xs text-muted-foreground">启用</span>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={onCancel}
            data-testid={`ai-provider-form-cancel-${mode}`}
          >
            <X className="mr-1 h-3.5 w-3.5" />
            取消
          </Button>
          <Button
            size="sm"
            onClick={() => onSubmit(draft)}
            disabled={!canSubmit}
            data-testid={`ai-provider-form-submit-${mode}`}
          >
            <Check className="mr-1 h-3.5 w-3.5" />
            {mode === "edit" ? "保存" : "添加"}
          </Button>
        </div>
      </div>
    </div>
  );
}
