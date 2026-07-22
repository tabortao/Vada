/**
 * AI 助理设置（v2.11.0：灵魂三件套 + 记忆 + 技能 三合一面板）
 *
 * 五 Tab 切换（v2.11.0 T-3003/T-3004）：
 * - 灵魂（SOUL.md）   — 人设 / 性格 / 语气
 * - 行为（AGENTS.md） — 工具调用 / 报告 / 复盘
 * - 用户（USER.md）   — 基本信息 / 偏好
 * - 记忆（数据库）    — 长期记忆（自动注入到 system prompt）
 * - 技能（.md 文件）  — 场景化提示词（按 trigger 命中后注入）
 *
 * 每个 Tab 操作：
 * - 灵魂/行为/用户：📂 用系统编辑器打开 + 🔄 重置 + 💾 保存
 * - 记忆：列表 + 增删改 + 启用/禁用 + 注入预览
 * - 技能：列表 + 启用/禁用 + 编辑 + 打开目录
 *
 * 文件位置：
 * - 灵魂/行为/用户：`${data_dir}/ai/{SOUL,AGENTS,USER}.md`
 * - 记忆：DB 表 `ai_memories`
 * - 技能：`${data_dir}/ai/skills/*.md`
 *
 * 子组件：
 * - `SoulSection`（主壳：Tab + 列表）
 * - `SoulEditor`（单文件编辑器：3 种 mode 复用）
 * - `MemoryPanel`（v2.11.0 T-3003：长期记忆 CRUD，单独文件 `MemorySection.tsx`）
 * - `SkillPanel`（v2.11.0 T-3004：技能 CRUD，单独文件 `SkillSection.tsx`）
 */
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { FolderOpen, RefreshCw, Save, FileText, Sparkles, BookOpen, User, Brain, Zap } from "lucide-react";
import { call } from "@/lib/tauri";
import { cn } from "@/lib/cn";
import { MemoryPanel } from "./MemorySection";
import { SkillPanel } from "./SkillSection";

interface SoulMeta {
  kind: "soul" | "agents" | "user";
  file_name: string;
  path: string;
  exists: boolean;
  size: number;
  modified_at: string | null;
}

type SoulKind = "soul" | "agents" | "user";
type TabValue = SoulKind | "memory" | "skill";

const TABS: Array<{ value: TabValue; label: string; icon: React.ComponentType<{ className?: string }>; description: string }> = [
  { value: "soul", label: "灵魂", icon: Sparkles, description: "AI 人设 / 性格 / 语气 / 边界" },
  { value: "agents", label: "行为", icon: BookOpen, description: "工具调用 / 报告生成 / 复盘规则" },
  { value: "user", label: "用户", icon: User, description: "基本信息 / 偏好 / 当前重点" },
  { value: "memory", label: "记忆", icon: Brain, description: "长期记忆（自动注入）" },
  { value: "skill", label: "技能", icon: Zap, description: "场景化提示词（/ 触发）" },
];

export function SoulSection() {
  const [activeTab, setActiveTab] = useState<TabValue>("soul");
  const { data: metas = [] } = useQuery({
    queryKey: ["ai-soul-meta"],
    queryFn: () => call<SoulMeta[]>("ai_soul_meta"),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          AI 助理
        </CardTitle>
        <CardDescription>
          灵魂三件套定义 AI 的「人设 / 行为 / 用户信息」，记忆系统自动注入用户偏好，技能按 / 触发。
          灵魂存于 <code className="text-xs">{"${data_dir}/ai/"}</code>，记忆存于数据库，技能存于 <code className="text-xs">{"${data_dir}/ai/skills/"}</code>。
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabValue)}>
          <TabsList className="grid w-full grid-cols-5">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <TabsTrigger key={t.value} value={t.value} className="flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
          {TABS.map((t) => {
            let content: React.ReactNode;
            if (t.value === "memory") {
              content = <MemoryPanel />;
            } else if (t.value === "skill") {
              content = <SkillPanel />;
            } else {
              content = <SoulEditor kind={t.value as SoulKind} meta={metas.find((m) => m.kind === t.value)} />;
            }
            return (
              <TabsContent key={t.value} value={t.value} className="mt-4">
                {content}
              </TabsContent>
            );
          })}
        </Tabs>
      </CardContent>
    </Card>
  );
}

/**
 * 单文件编辑器
 */
function SoulEditor({ kind, meta }: { kind: SoulKind; meta: SoulMeta | undefined }) {
  const qc = useQueryClient();
  const [content, setContent] = useState<string>("");
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // 加载内容
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    call<string>("ai_soul_read", { kind })
      .then((c) => {
        if (!cancelled) {
          setContent(c);
          setDirty(false);
        }
      })
      .catch((e) => setMessage(`❌ 加载失败：${e}`))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [kind]);

  const save = useMutation({
    mutationFn: () => call<void>("ai_soul_write", { kind, content }),
    onSuccess: () => {
      setDirty(false);
      setMessage("✅ 已保存");
      qc.invalidateQueries({ queryKey: ["ai-soul-meta"] });
      setTimeout(() => setMessage(null), 3000);
    },
    onError: (e) => setMessage(`❌ 保存失败：${e}`),
  });

  const reset = useMutation({
    mutationFn: () => call<string>("ai_soul_reset", { kind }),
    onSuccess: (newContent) => {
      setContent(newContent);
      setDirty(false);
      setMessage("🔄 已重置为默认");
      qc.invalidateQueries({ queryKey: ["ai-soul-meta"] });
      setTimeout(() => setMessage(null), 3000);
    },
    onError: (e) => setMessage(`❌ 重置失败：${e}`),
  });

  const openInEditor = useMutation({
    mutationFn: () => call<void>("ai_soul_open_in_editor", { kind }),
    onError: (e) => setMessage(`❌ 打开失败：${e}`),
  });

  return (
    <div className="space-y-3">
      {/* 顶部操作栏 */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => openInEditor.mutate()}
          disabled={openInEditor.isPending}
          data-testid={`soul-open-${kind}`}
        >
          <FolderOpen className="mr-1 h-3.5 w-3.5" />
          用系统编辑器打开
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => reset.mutate()}
          disabled={reset.isPending}
          data-testid={`soul-reset-${kind}`}
        >
          <RefreshCw className={cn("mr-1 h-3.5 w-3.5", reset.isPending && "animate-spin")} />
          重置为默认
        </Button>
        <div className="ml-auto flex items-center gap-2">
          {meta && (
            <Badge variant="outline" className="text-[10px]">
              {formatSize(meta.size)} · {meta.modified_at ?? "未修改"}
            </Badge>
          )}
          {dirty && (
            <Badge variant="default" className="text-[10px]">
              未保存
            </Badge>
          )}
          <Button
            size="sm"
            onClick={() => save.mutate()}
            disabled={!dirty || save.isPending}
            data-testid={`soul-save-${kind}`}
          >
            <Save className="mr-1 h-3.5 w-3.5" />
            {save.isPending ? "保存中..." : "保存"}
          </Button>
        </div>
      </div>

      {/* 编辑器 */}
      <Textarea
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          setDirty(true);
        }}
        disabled={loading}
        rows={20}
        className="font-mono text-xs leading-relaxed"
        data-testid={`soul-textarea-${kind}`}
      />

      {/* 提示信息 */}
      {message && (
        <p className="text-xs text-muted-foreground" data-testid={`soul-message-${kind}`}>
          {message}
        </p>
      )}

      {/* 帮助提示 */}
      <div className="flex items-start gap-2 rounded-md border border-dashed border-border p-2 text-[11px] text-muted-foreground">
        <FileText className="mt-0.5 h-3 w-3 flex-shrink-0" />
        <div>
          <p>
            提示：编辑后保存即生效，下次 AI 对话自动加载。
            点击「用系统编辑器打开」可用 Typora / VSCode 等 Markdown 编辑器编辑。
          </p>
          <p className="mt-1">
            路径：<code className="text-[10px]">{meta?.path ?? `${kind}.md`}</code>
          </p>
        </div>
      </div>
    </div>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
