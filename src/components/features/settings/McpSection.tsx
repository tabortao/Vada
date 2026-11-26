/**
 * MCP 端点设置卡片（v2.13.0 / T-3033）
 *
 * ## 功能
 * 启用 Vada 内置 MCP（Model Context Protocol）服务，让 Claude Desktop /
 * Cursor / Windsurf / Cherry Studio 等第三方 AI 工具通过
 * `POST /mcp`（JSON-RPC 2.0 over Streamable HTTP）调用 Vada 的 17 个 AI 工具。
 *
 * ## 布局
 * 1. 启用总开关（`mcp.enabled`）
 * 2. 端点 URL（`http://bind:port/mcp`）+ 一键复制
 * 3. 客户端配置示例（Claude Desktop `mcpServers` JSON 片段）
 * 4. CORS 子开关 + Origin 列表（手机 / 浏览器客户端需开启）
 * 5. 服务状态指示（运行中 / 待重启 / 已停止）+ 「立即重启」按钮
 *
 * ## 与 ApiSection 关系
 * - MCP 与 RESTful API 共享同端口 1421 + 共享 Token
 * - API 关闭时 MCP 不可用（无论本开关如何）
 * - 配置变更后必须调 `api_server_restart` 才能生效
 */
import { useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Plug,
  Copy,
  Check,
  AlertTriangle,
  RotateCw,
  CheckCircle2,
  XCircle,
  Trash2,
  Plus,
  Bot,
  Server,
} from "lucide-react";
import { useRestartApiServer } from "@/hooks/useMcpServer";
import { errorMessage } from "@/lib/errors";
import type { ApiConfig, McpConfig } from "@/types/settings";

interface Props {
  /** RESTful API 配置（用于展示端点 URL、读取 bind/port） */
  api: ApiConfig;
  /** MCP 配置 */
  mcp: McpConfig;
  /** 更新 mcp 配置（不直接调 API；上层 patch 会通过 settings_update 持久化） */
  onChange: (mcp: McpConfig) => void;
  /**
   * v2.13.1 / T-3033-fix：更新 api 配置。
   * 当用户开启 MCP 但 API 还未启用时，自动开启 API（MCP 依赖 API 端口）。
   * 默认 no-op（向后兼容旧调用方）。
   */
  onApiChange?: (api: ApiConfig) => void;
}

/**
 * 单条 Origin 行（"http://192.168.1.10:1421"）
 * - 空 = 无效，输入框允许
 * - 重复 = 视为同一项（提示但不阻止，因为特殊字符可能含通配）
 */
function isValidOrigin(o: string): boolean {
  if (!o) return false;
  if (o === "*") return true;
  // 必须能解析为 URL（含 scheme + host）
  try {
    const u = new URL(o);
    return !!u.protocol && !!u.host;
  } catch {
    return false;
  }
}

export function McpSection({ api, mcp, onChange, onApiChange }: Props) {
  const restartMutation = useRestartApiServer();

  // 新增 Origin 输入框临时值
  const [newOrigin, setNewOrigin] = useState("");
  // 端点 URL 复制反馈
  const [copied, setCopied] = useState<"endpoint" | "config" | null>(null);
  // 重启状态提示
  const [restartHint, setRestartHint] = useState<string | null>(null);
  const [restartError, setRestartError] = useState<string | null>(null);

  // 跟踪上一次已应用配置，用于判断是否需要重启
  const lastAppliedRef = useRef({ ...mcp });

  // 任意字段变更即标记「待重启」
  const [needsRestart, setNeedsRestart] = useState(false);
  useEffect(() => {
    const last = lastAppliedRef.current;
    const dirty =
      last.enabled !== mcp.enabled ||
      last.cors_enabled !== mcp.cors_enabled ||
      JSON.stringify(last.cors_origins) !== JSON.stringify(mcp.cors_origins);
    setNeedsRestart(dirty);
  }, [mcp.enabled, mcp.cors_enabled, mcp.cors_origins]);

  /**
   * v2.13.1 / T-3033-fix：用户开启 MCP 时自动开启 API。
   * - MCP 依赖 API 端口（共用 1421），API 未启用时 MCP 即使 enabled 也无效
   * - 反向（用户关闭 MCP）不动 API：用户可能只用 RESTful API
   * - 反向（用户关闭 API）不动 MCP：MCP 仍可能是 enabled，只是不工作
   */
  function handleEnabledChange(enabled: boolean) {
    onChange({ ...mcp, enabled });
    if (enabled && !api.enabled && onApiChange) {
      onApiChange({ ...api, enabled: true });
    }
  }

  // 端点 URL
  const endpointUrl = `http://${api.bind}:${api.port}/mcp`;

  // Claude Desktop 客户端配置示例（用首位启用的 token，没有则显示占位）
  const sampleToken =
    api.tokens.find((t) => t.enabled)?.token ?? "YOUR_VADA_API_TOKEN";
  const clientConfig = JSON.stringify(
    {
      mcpServers: {
        vada: {
          url: endpointUrl,
          headers: {
            Authorization: `Bearer ${sampleToken}`,
          },
        },
      },
    },
    null,
    2,
  );

  async function copyToClipboard(text: string, key: "endpoint" | "config") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // 浏览器拒绝剪贴板时静默
    }
  }

  function handleAddOrigin() {
    const trimmed = newOrigin.trim();
    if (!trimmed) return;
    if (!isValidOrigin(trimmed)) {
      setRestartError(`Origin 格式无效：${trimmed}（需为 URL 或 "*"）`);
      return;
    }
    if (mcp.cors_origins.includes(trimmed)) {
      setRestartError(`Origin 已存在：${trimmed}`);
      return;
    }
    onChange({ ...mcp, cors_origins: [...mcp.cors_origins, trimmed] });
    setNewOrigin("");
    setRestartError(null);
  }

  function handleRemoveOrigin(o: string) {
    onChange({
      ...mcp,
      cors_origins: mcp.cors_origins.filter((x) => x !== o),
    });
  }

  async function handleRestart() {
    setRestartHint(null);
    setRestartError(null);
    try {
      await restartMutation.mutateAsync();
      lastAppliedRef.current = { ...mcp };
      setNeedsRestart(false);
      setRestartHint(
        mcp.enabled
          ? `已重启，MCP 端点 @ ${endpointUrl}`
          : "已停止",
      );
    } catch (err) {
      setRestartError(errorMessage(err));
    }
  }

  return (
    <div className="space-y-4" data-testid="settings-mcp-section">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            MCP 服务
          </CardTitle>
          <CardDescription>
            启用后第三方 AI 工具（Claude Desktop / Cursor / Windsurf / Cherry
            Studio）可通过 MCP 协议调用 Vada 的 17 个 AI 工具
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 总开关 */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">启用 MCP 端点</div>
              <p className="text-xs text-muted-foreground">
                关闭后 /mcp 路由将立即从 API 服务中移除
              </p>
            </div>
            <Switch
              checked={mcp.enabled}
              onCheckedChange={handleEnabledChange}
              data-testid="mcp-enabled-switch"
            />
          </div>

          <Separator />

          {/* 端点 URL + 复制 */}
          <div className="space-y-1.5">
            <Label className="text-xs">端点 URL</Label>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={endpointUrl}
                className="font-mono text-xs"
                data-testid="mcp-endpoint-url"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => copyToClipboard(endpointUrl, "endpoint")}
                data-testid="mcp-endpoint-copy-btn"
              >
                {copied === "endpoint" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground">
              与 RESTful API 共用端口 {api.port}，路径 /mcp
            </p>
          </div>

          {/* 客户端配置示例 */}
          <div className="space-y-1.5">
            <Label className="text-xs">客户端配置示例（Claude Desktop）</Label>
            <div className="relative">
              <pre
                className="overflow-x-auto rounded-md border border-border bg-secondary/30 p-3 font-mono text-[11px] leading-relaxed"
                data-testid="mcp-client-config"
              >
                {clientConfig}
              </pre>
              <Button
                size="sm"
                variant="outline"
                className="absolute right-2 top-2 h-6 px-2 text-[10px]"
                onClick={() => copyToClipboard(clientConfig, "config")}
                data-testid="mcp-config-copy-btn"
              >
                {copied === "config" ? (
                  <>
                    <Check className="mr-1 h-3 w-3" />
                    已复制
                  </>
                ) : (
                  <>
                    <Copy className="mr-1 h-3 w-3" />
                    复制
                  </>
                )}
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground">
              将上方 JSON 保存到 Claude Desktop 的
              <code className="mx-1 rounded bg-secondary px-1">
                claude_desktop_config.json
              </code>
              的 mcpServers 字段
            </p>
          </div>

          {/* CORS 子配置 */}
          <div className="space-y-2 rounded-md border border-border p-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Server className="h-3.5 w-3.5" />
                  允许跨域连接（CORS）
                </div>
                <p className="text-xs text-muted-foreground">
                  浏览器 / 手机远程客户端需要开启（Claude Desktop 等本地工具不需要）
                </p>
              </div>
              <Switch
                checked={mcp.cors_enabled}
                onCheckedChange={(v) =>
                  onChange({ ...mcp, cors_enabled: v })
                }
                data-testid="mcp-cors-enabled-switch"
              />
            </div>

            {mcp.cors_enabled && (
              <div className="space-y-2 pt-1">
                <Label className="text-xs">允许的 Origin 列表</Label>
                <div className="flex items-center gap-2">
                  <Input
                    value={newOrigin}
                    onChange={(e) => setNewOrigin(e.target.value)}
                    placeholder="例如 http://192.168.1.10:1421 或 *"
                    className="font-mono text-xs"
                    data-testid="mcp-origin-input"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleAddOrigin();
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleAddOrigin}
                    data-testid="mcp-origin-add-btn"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {mcp.cors_origins.length === 0 ? (
                  <div
                    className="rounded-md border border-dashed border-border p-2 text-center text-[10px] text-muted-foreground"
                    data-testid="mcp-origins-empty"
                  >
                    暂无 Origin。空列表将被识别为全放行（与 "*" 等价）
                  </div>
                ) : (
                  <ul
                    className="space-y-1"
                    data-testid="mcp-origins-list"
                  >
                    {mcp.cors_origins.map((o) => (
                      <li
                        key={o}
                        className="flex items-center justify-between rounded-md border border-border bg-card px-2 py-1"
                        data-testid="mcp-origin-row"
                      >
                        <span className="truncate font-mono text-xs">{o}</span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={() => handleRemoveOrigin(o)}
                          data-testid="mcp-origin-remove-btn"
                        >
                          <Trash2 className="h-3 w-3 text-red-500" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {mcp.cors_origins.some((o) => o === "*") && (
                  <div
                    className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-[10px] text-amber-700 dark:text-amber-300"
                    data-testid="mcp-cors-warn"
                  >
                    <AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />
                    <span>
                      包含 <code className="font-mono">"*"</code> {"→"}
                      任意来源都可连接（手机 / 浏览器调试时方便，但不要在公网长期开启）
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 服务状态指示 + 重启按钮 */}
          <div
            className="flex items-center justify-between rounded-md border border-border bg-secondary/30 px-3 py-2"
            data-testid="mcp-status"
          >
            <div className="flex items-center gap-2 text-xs">
              {api.enabled ? (
                mcp.enabled ? (
                  needsRestart ? (
                    <>
                      <RotateCw className="h-3.5 w-3.5 text-amber-500" />
                      <span>配置已修改，待重启</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                      <span>运行中 @ {endpointUrl}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        17 tools
                      </Badge>
                    </>
                  )
                ) : needsRestart ? (
                  <>
                    <RotateCw className="h-3.5 w-3.5 text-amber-500" />
                    <span>已禁用，待重启</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-muted-foreground">已禁用</span>
                  </>
                )
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5 text-red-500" />
                  <span className="text-red-600 dark:text-red-400">
                    RESTful API 未启动（请先在「API 接入」启用）
                  </span>
                </>
              )}
            </div>
            {needsRestart && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleRestart}
                disabled={restartMutation.isPending}
                data-testid="mcp-restart-btn"
              >
                <RotateCw className="h-3.5 w-3.5" />
                {restartMutation.isPending ? "重启中…" : "立即重启"}
              </Button>
            )}
          </div>

          {restartHint && (
            <div
              className="text-xs text-green-600 dark:text-green-400"
              data-testid="mcp-restart-hint"
            >
              ✅ {restartHint}
            </div>
          )}
          {restartError && (
            <div
              className="text-xs text-red-600 dark:text-red-400"
              data-testid="mcp-restart-error"
            >
              ❌ {restartError}
            </div>
          )}

          {!api.enabled && (
            <div
              className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300"
              data-testid="mcp-api-disabled-warn"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>
                MCP 依赖 RESTful API 服务。请先在「API 接入」启用并生成至少一个 Token。
              </span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
