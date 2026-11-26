/**
 * AI 记忆管理 UI（v2.11.0 T-3003）
 *
 * 提供：
 * - 列表（按类别分组 / 关键字过滤 / 启用筛选）
 * - 新增 / 编辑 / 删除
 * - 启用 / 禁用切换
 * - 一键启用所有 / 禁用所有
 * - 注入预览（看实际喂给 LLM 的记忆清单）
 *
 * 使用：
 * - 数据存储：Rust `ai_memories` 表（SQLite）
 * - 自动注入：每次 AI chat 由 `ai_chat` 命令自动拼到 system prompt
 *
 * 与灵魂三件套的关系：
 * - SOUL.md / AGENTS.md / USER.md：3 份固定文件，写死的角色设定
 * - ai_memories：N 条用户偏好 / 习惯 / 项目背景，结构化存储
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  Plus, Pencil, Trash2, Search, Brain, Power, PowerOff, Sparkles, Eye, ListChecks,
} from "lucide-react";
import { call } from "@/lib/tauri";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/errors";
import type {
  AiMemory, AiMemoryFilter, AiMemoryInput, AiMemoryMeta, AiMemoryPromptItem, AiMemoryUpdate, AiMemoryKindStats,
} from "@/types/aiMemory";
import { MEMORY_KIND_COLORS, MEMORY_KIND_LABELS } from "@/types/aiMemory";

// ============================================================
// 主组件
// ============================================================

export function MemoryPanel() {
  const [filterKind, setFilterKind] = useState<string>("all");
  const [filterEnabled, setFilterEnabled] = useState<string>("all");
  const [keyword, setKeyword] = useState<string>("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const filter: AiMemoryFilter = useMemo(
    () => ({
      ...(filterKind !== "all" ? { kind: filterKind } : {}),
      ...(filterEnabled === "1" ? { enabled: 1 } : filterEnabled === "0" ? { enabled: 0 } : {}),
      ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
    }),
    [filterKind, filterEnabled, keyword],
  );

  const { data: memories = [] } = useQuery({
    queryKey: ["ai-memory", filter],
    queryFn: () => call<AiMemory[]>("ai_memory_list", { filter: Object.keys(filter).length ? filter : null }),
  });

  const { data: stats = [] } = useQuery({
    queryKey: ["ai-memory-stats"],
    queryFn: () => call<AiMemoryKindStats[]>("ai_memory_kind_stats"),
  });

  const { data: meta } = useQuery({
    queryKey: ["ai-memory-meta"],
    queryFn: () => call<AiMemoryMeta>("ai_memory_meta"),
  });

  const total = memories.length;
  const enabledCount = memories.filter((m) => m.enabled === 1).length;

  return (
    <div className="space-y-4">
      {/* 顶部：统计 + 操作 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Brain className="h-4 w-4 text-accent" />
            长期记忆
          </CardTitle>
          <CardDescription>
            AI 助理每次对话会自动注入「启用」的记忆到 system prompt，实现个性化。
            当前 {enabledCount} / {total} 条启用，注入上限 {meta?.max_inject_count ?? 20} 条。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* 工具栏 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索 key 或 content"
                className="h-9 pl-7 text-xs"
                data-testid="memory-search"
              />
            </div>
            <Select value={filterKind} onValueChange={setFilterKind}>
              <SelectTrigger className="h-9 w-[120px] text-xs" data-testid="memory-filter-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类别</SelectItem>
                <SelectItem value="preference">偏好</SelectItem>
                <SelectItem value="habit">习惯</SelectItem>
                <SelectItem value="project">项目</SelectItem>
                <SelectItem value="user_info">用户</SelectItem>
                <SelectItem value="custom">自定义</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterEnabled} onValueChange={setFilterEnabled}>
              <SelectTrigger className="h-9 w-[110px] text-xs" data-testid="memory-filter-enabled">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部</SelectItem>
                <SelectItem value="1">已启用</SelectItem>
                <SelectItem value="0">已禁用</SelectItem>
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPreviewOpen(true)}
              data-testid="memory-preview"
            >
              <Eye className="mr-1 h-3.5 w-3.5" />
              注入预览
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingId(null);
                setEditorOpen(true);
              }}
              data-testid="memory-add"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              新增记忆
            </Button>
          </div>

          {/* 类别统计 */}
          {stats.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {stats.map((s) => (
                <Badge
                  key={s.kind}
                  variant="outline"
                  className="cursor-pointer"
                  style={{ borderColor: MEMORY_KIND_COLORS[s.kind] ?? "#6B7280" }}
                  onClick={() => setFilterKind(s.kind)}
                >
                  {MEMORY_KIND_LABELS[s.kind] ?? s.kind}: {s.enabled_count}/{s.count}
                </Badge>
              ))}
            </div>
          )}

          {/* 列表 */}
          {memories.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              {keyword || filterKind !== "all" || filterEnabled !== "all"
                ? "没有匹配的记忆"
                : "还没有记忆，点击「新增记忆」开始"}
            </div>
          ) : (
            <div className="space-y-2">
              {memories.map((m) => (
                <MemoryCard
                  key={m.id}
                  memory={m}
                  onEdit={() => {
                    setEditingId(m.id);
                    setEditorOpen(true);
                  }}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 编辑/新增弹窗 */}
      <MemoryEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        editingId={editingId}
      />

      {/* 注入预览弹窗 */}
      <MemoryPreviewDialog open={previewOpen} onOpenChange={setPreviewOpen} />
    </div>
  );
}

// ============================================================
// 单条记忆卡片
// ============================================================

function MemoryCard({ memory, onEdit }: { memory: AiMemory; onEdit: () => void }) {
  const qc = useQueryClient();
  const setEnabled = useMutation({
    mutationFn: (enabled: boolean) =>
      call<AiMemory>("ai_memory_set_enabled", { id: memory.id, enabled }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-memory"] });
      qc.invalidateQueries({ queryKey: ["ai-memory-stats"] });
    },
  });
  const del = useMutation({
    mutationFn: () => call<void>("ai_memory_delete", { id: memory.id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-memory"] });
      qc.invalidateQueries({ queryKey: ["ai-memory-stats"] });
    },
  });

  const color = MEMORY_KIND_COLORS[memory.kind] ?? "#6B7280";
  const label = MEMORY_KIND_LABELS[memory.kind] ?? memory.kind;

  return (
    <div
      className={cn(
        "group rounded-md border border-border bg-card p-3 transition-colors",
        !memory.enabled && "opacity-60",
      )}
      data-testid={`memory-card-${memory.id}`}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <Badge
              variant="outline"
              className="font-medium"
              style={{ borderColor: color, color }}
            >
              {label}
            </Badge>
            <span className="font-mono text-muted-foreground">{memory.key}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">重要度 {memory.importance.toFixed(1)}</span>
            {memory.use_count > 0 && (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground">已用 {memory.use_count} 次</span>
              </>
            )}
            {memory.last_used_at && (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground">最近 {memory.last_used_at.slice(0, 10)}</span>
              </>
            )}
          </div>
          <p className="text-sm leading-relaxed text-foreground">{memory.content}</p>
          {memory.tags && memory.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {memory.tags.map((t) => (
                <Badge key={t} variant="secondary" className="text-[10px]">
                  {t}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Switch
            checked={memory.enabled === 1}
            onCheckedChange={(checked) => setEnabled.mutate(checked)}
            data-testid={`memory-enabled-${memory.id}`}
          />
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={onEdit}
            data-testid={`memory-edit-${memory.id}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={() => {
              if (confirm(`确定删除「${memory.key}」？`)) {
                del.mutate();
              }
            }}
            data-testid={`memory-delete-${memory.id}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 编辑/新增弹窗
// ============================================================

function MemoryEditorDialog({
  open,
  onOpenChange,
  editingId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editingId: string | null;
}) {
  const qc = useQueryClient();
  const isEdit = editingId !== null;

  const [kind, setKind] = useState<string>("preference");
  const [key, setKey] = useState<string>("");
  const [content, setContent] = useState<string>("");
  const [source, setSource] = useState<string>("user");
  const [importance, setImportance] = useState<number>(0.5);
  const [tagsInput, setTagsInput] = useState<string>("");
  const [enabled, setEnabled] = useState<number>(1);
  const [error, setError] = useState<string | null>(null);

  // 加载待编辑的记忆
  const { data: editing } = useQuery({
    queryKey: ["ai-memory-get", editingId],
    queryFn: () => call<AiMemory>("ai_memory_get", { id: editingId! }),
    enabled: open && isEdit,
  });

  useEffect(() => {
    if (open) {
      setError(null);
      if (editing) {
        setKind(editing.kind);
        setKey(editing.key);
        setContent(editing.content);
        setSource(editing.source);
        setImportance(editing.importance);
        setTagsInput(editing.tags?.join(", ") ?? "");
        setEnabled(editing.enabled);
      } else if (!isEdit) {
        setKind("preference");
        setKey("");
        setContent("");
        setSource("user");
        setImportance(0.5);
        setTagsInput("");
        setEnabled(1);
      }
    }
  }, [open, editing, isEdit]);

  const save = useMutation({
    mutationFn: async () => {
      const tags = tagsInput
        .split(/[,，]/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
      if (isEdit && editingId) {
        const update: AiMemoryUpdate = {
          content,
          source,
          importance,
          enabled,
          tags: tags,
        };
        return call<AiMemory>("ai_memory_update", { id: editingId, input: update });
      } else {
        const input: AiMemoryInput = {
          kind,
          key: key.trim(),
          content,
          source,
          importance,
          enabled,
          tags: tags.length > 0 ? tags : null,
        };
        return call<AiMemory>("ai_memory_create", { input });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-memory"] });
      qc.invalidateQueries({ queryKey: ["ai-memory-stats"] });
      onOpenChange(false);
    },
    onError: (e) => setError(errorMessage(e)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="memory-editor-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-accent" />
            {isEdit ? "编辑记忆" : "新增记忆"}
          </DialogTitle>
          <DialogDescription>
            记忆会自动注入到 AI 对话的 system prompt，无需手动调用
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">类别</label>
              <Select value={kind} onValueChange={setKind} disabled={isEdit}>
                <SelectTrigger className="h-9 text-xs" data-testid="memory-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="preference">偏好</SelectItem>
                  <SelectItem value="habit">习惯</SelectItem>
                  <SelectItem value="project">项目</SelectItem>
                  <SelectItem value="user_info">用户</SelectItem>
                  <SelectItem value="custom">自定义</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Key（同类下唯一）</label>
              <Input
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="如 pref.coffee"
                className="h-9 text-xs font-mono"
                disabled={isEdit}
                data-testid="memory-key"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">内容</label>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={3}
              placeholder="如：用户喜欢美式咖啡，下午 3 点后不喝"
              className="text-xs"
              data-testid="memory-content"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">来源</label>
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger className="h-9 text-xs" data-testid="memory-source">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">用户手动</SelectItem>
                  <SelectItem value="ai">AI 提取</SelectItem>
                  <SelectItem value="system">系统预设</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">
                重要度（{importance.toFixed(2)}）
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={importance}
                onChange={(e) => setImportance(parseFloat(e.target.value))}
                className="block w-full pt-1.5"
                data-testid="memory-importance"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">标签（逗号分隔）</label>
              <Input
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="如 work, morning"
                className="h-9 text-xs"
                data-testid="memory-tags"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">启用</label>
              <div className="flex h-9 items-center">
                <Switch
                  checked={enabled === 1}
                  onCheckedChange={(c) => setEnabled(c ? 1 : 0)}
                  data-testid="memory-enabled-switch"
                />
                <span className="ml-2 text-xs text-muted-foreground">
                  {enabled === 1 ? "已启用（自动注入）" : "已禁用"}
                </span>
              </div>
            </div>
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            size="sm"
            onClick={() => save.mutate()}
            disabled={save.isPending || !content.trim() || (!isEdit && !key.trim())}
            data-testid="memory-save"
          >
            {save.isPending ? "保存中..." : "保存"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// 注入预览弹窗
// ============================================================

function MemoryPreviewDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["ai-memory-prompt-items"],
    queryFn: () => call<AiMemoryPromptItem[]>("ai_memory_prompt_items"),
    enabled: open,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" data-testid="memory-preview-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            AI 注入预览
          </DialogTitle>
          <DialogDescription>
            实际喂给 LLM 的记忆清单（按 importance 排序，取前 {items.length} 条）
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto rounded-md border border-border bg-muted/30 p-3">
          {isLoading ? (
            <p className="text-xs text-muted-foreground">加载中...</p>
          ) : items.length === 0 ? (
            <p className="text-xs text-muted-foreground">没有启用的记忆</p>
          ) : (
            <ol className="space-y-1.5 text-xs">
              {items.map((it, idx) => (
                <li key={it.id} className="flex items-start gap-2">
                  <span className="text-muted-foreground">{idx + 1}.</span>
                  <span className="flex-1">
                    <span className="font-mono text-muted-foreground">[{it.kind}]</span>{" "}
                    <span className="text-foreground">{it.content}</span>
                    <span className="ml-1 text-[10px] text-muted-foreground">
                      (重要度 {it.importance.toFixed(1)})
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
