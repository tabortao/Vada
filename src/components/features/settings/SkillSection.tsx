/**
 * AI 技能管理 UI（v2.11.0 T-3004）
 *
 * 提供：
 * - 技能列表（启用 / 禁用 / 删除）
 * - 触发词（trigger）查看
 * - 「用资源管理器打开目录」快捷入口
 * - 「打开文件」编辑（双击 / 编辑按钮）
 *
 * 与灵魂 / 记忆的关系：
 * - 灵魂：AI 人设 / 行为规则（自动注入）
 * - 记忆：用户偏好（自动注入，按 importance 排序）
 * - 技能：场景化提示词（按 trigger 命中后注入）
 *
 * 技能文件位置：`${data_dir}/ai/skills/`
 * 默认技能：`src-tauri/assets/ai_defaults/skills/`（编译期嵌入，bootstrap 时复制）
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Plus, Trash2, FolderOpen, Edit3, Sparkles, Zap } from "lucide-react";
import { call } from "@/lib/tauri";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/errors";

interface SkillMeta {
  id: string;
  file_name: string;
  name: string;
  description: string;
  trigger: string;
  enabled: boolean;
  path: string;
  size: number;
  is_system: boolean;
  modified_at: string | null;
}

interface SkillContent {
  meta: SkillMeta;
  body: string;
}

interface SkillMetaInfo {
  skills_dir: string;
  total_count: number;
  enabled_count: number;
}

export function SkillPanel() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newFileName, setNewFileName] = useState("");

  const { data: skills = [] } = useQuery({
    queryKey: ["ai-skill-list"],
    queryFn: () => call<SkillMeta[]>("ai_skill_list"),
  });

  const { data: meta } = useQuery({
    queryKey: ["ai-skill-meta"],
    queryFn: () => call<SkillMetaInfo>("ai_skill_meta"),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-4 w-4 text-accent" />
            技能
          </CardTitle>
          <CardDescription>
            每个技能是一份 Markdown 提示词，包含 YAML 元信息（name / trigger / enabled）和正文（执行流程 / 输出格式 / 示例）。
            在聊天框输入 <code className="text-xs">/trigger</code> 即可触发对应技能。
            文件存于 <code className="text-xs">{meta?.skills_dir ?? "${data_dir}/ai/skills/"}</code>，当前 {meta?.enabled_count ?? 0} / {meta?.total_count ?? 0} 启用。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* 工具栏 */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => call<void>("ai_skill_open_dir")}
              data-testid="skill-open-dir"
            >
              <FolderOpen className="mr-1 h-3.5 w-3.5" />
              打开技能目录
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingId(null);
                setNewFileName("");
                setEditorOpen(true);
              }}
              data-testid="skill-add"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              新建技能
            </Button>
          </div>

          {/* 列表 */}
          {skills.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              技能目录为空，可点击「新建技能」或把 .md 文件放到技能目录
            </div>
          ) : (
            <div className="space-y-2">
              {skills.map((s) => (
                <SkillCard
                  key={s.id}
                  skill={s}
                  onEdit={() => {
                    setEditingId(s.id);
                    setEditorOpen(true);
                  }}
                />
              ))}
            </div>
          )}

          {/* 帮助提示 */}
          <div className="flex items-start gap-2 rounded-md border border-dashed border-border p-2 text-[11px] text-muted-foreground">
            <Sparkles className="mt-0.5 h-3 w-3 flex-shrink-0" />
            <div>
              <p>
                技能文件用 YAML frontmatter 描述元信息，例如：
              </p>
              <pre className="mt-1 overflow-x-auto rounded bg-muted/40 p-1.5 text-[10px]">
{`---
name: 周报生成
description: 基于本周完成的任务自动生成 Markdown 周报
trigger: /weekly
enabled: true
---

# 流程
1. 调 list_tasks 拿本周完成
2. 按模板生成报告`}
              </pre>
              <p className="mt-1">
                修改或新增 .md 文件后，刷新本页即可看到。
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 编辑器弹窗 */}
      <SkillEditorDialog
        open={editorOpen}
        onOpenChange={(v) => {
          setEditorOpen(v);
          if (!v) {
            setEditingId(null);
            setNewFileName("");
          }
        }}
        editingId={editingId}
        newFileName={newFileName}
        setNewFileName={setNewFileName}
      />
    </div>
  );
}

// ============================================================
// 单条技能卡片
// ============================================================

function SkillCard({ skill, onEdit }: { skill: SkillMeta; onEdit: () => void }) {
  const qc = useQueryClient();
  const setEnabled = useMutation({
    mutationFn: (enabled: boolean) =>
      call<SkillMeta>("ai_skill_set_enabled", { id: skill.id, enabled }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-skill-list"] });
      qc.invalidateQueries({ queryKey: ["ai-skill-meta"] });
    },
  });
  const del = useMutation({
    mutationFn: () => call<void>("ai_skill_delete", { id: skill.id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-skill-list"] });
      qc.invalidateQueries({ queryKey: ["ai-skill-meta"] });
    },
  });

  return (
    <div
      className={cn(
        "group rounded-md border border-border bg-card p-3 transition-colors",
        !skill.enabled && "opacity-60",
      )}
      data-testid={`skill-card-${skill.id}`}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <Badge variant="outline" className="font-mono">
              {skill.trigger}
            </Badge>
            <span className="font-medium text-foreground">{skill.name}</span>
            {skill.is_system && (
              <Badge variant="secondary" className="text-[10px]">系统</Badge>
            )}
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{skill.file_name}</span>
            {skill.size > 0 && (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground">{formatSize(skill.size)}</span>
              </>
            )}
            {skill.modified_at && (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground">最近 {skill.modified_at}</span>
              </>
            )}
          </div>
          {skill.description && (
            <p className="text-xs leading-relaxed text-muted-foreground">{skill.description}</p>
          )}
          <p className="text-[10px] text-muted-foreground/70">
            路径：<code>{skill.path}</code>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Switch
            checked={skill.enabled}
            onCheckedChange={(checked) => setEnabled.mutate(checked)}
            data-testid={`skill-enabled-${skill.id}`}
          />
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            onClick={onEdit}
            data-testid={`skill-edit-${skill.id}`}
          >
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={() => {
              if (confirm(`确定删除「${skill.name}」？`)) {
                del.mutate();
              }
            }}
            data-testid={`skill-delete-${skill.id}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 编辑器弹窗
// ============================================================

function SkillEditorDialog({
  open,
  onOpenChange,
  editingId,
  newFileName,
  setNewFileName,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editingId: string | null;
  newFileName: string;
  setNewFileName: (v: string) => void;
}) {
  const qc = useQueryClient();
  const isEdit = editingId !== null;

  const [content, setContent] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // 加载待编辑的技能
  const { data: editing } = useQuery({
    queryKey: ["ai-skill-read", editingId],
    queryFn: () => call<SkillContent>("ai_skill_read", { id: editingId! }),
    enabled: open && isEdit,
  });

  // 编辑模式：进入时填充
  useEffect(() => {
    if (open && isEdit && editing) {
      setContent(buildRaw(editing.meta, editing.body));
    }
    if (open && !isEdit && newFileName) {
      setContent(buildNewTemplate(newFileName));
    }
    if (!open) {
      setContent("");
      setError(null);
    }
  }, [open, isEdit, editing, newFileName]);

  const save = useMutation({
    mutationFn: async () => {
      if (isEdit && editingId) {
        return call<void>("ai_skill_write", { id: editingId, content });
      } else {
        const id = newFileName.trim();
        if (!id) throw new Error("文件名不能为空");
        return call<void>("ai_skill_write", { id, content });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-skill-list"] });
      qc.invalidateQueries({ queryKey: ["ai-skill-meta"] });
      onOpenChange(false);
    },
    onError: (e) => setError(errorMessage(e)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" data-testid="skill-editor-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-accent" />
            {isEdit ? `编辑技能：${editingId}` : "新建技能"}
          </DialogTitle>
          <DialogDescription>
            用 YAML frontmatter 描述元信息（name / description / trigger / enabled），正文写执行流程
          </DialogDescription>
        </DialogHeader>
        {!isEdit && (
          <div className="space-y-1">
            <label className="text-xs font-medium">文件名（不含 .md）</label>
            <input
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder="如 weekly-report"
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs font-mono"
              data-testid="skill-new-id"
            />
          </div>
        )}
        <div className="space-y-1">
          <label className="text-xs font-medium">完整内容（含 frontmatter）</label>
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={18}
            className="font-mono text-xs leading-relaxed"
            placeholder="---\nname: 我的技能\ntrigger: /my\nenabled: true\n---\n\n# 流程\n1. ..."
            data-testid="skill-content"
          />
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            size="sm"
            onClick={() => save.mutate()}
            disabled={save.isPending || !content.trim() || (!isEdit && !newFileName.trim())}
            data-testid="skill-save"
          >
            {save.isPending ? "保存中..." : "保存"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// 辅助函数
// ============================================================

function buildRaw(meta: SkillMeta, body: string): string {
  // 重新组装 YAML frontmatter（避免破坏原内容）
  return `---\nname: ${meta.name}\ndescription: ${meta.description}\ntrigger: ${meta.trigger}\nenabled: ${meta.enabled}\n---\n\n${body}`;
}

function buildNewTemplate(id: string): string {
  return `---
name: ${id}
description: 技能描述（必填）
trigger: /${id}
enabled: true
---

# 流程
1. 第一步
2. 第二步

# 输出格式
...

# 注意事项
...
`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
