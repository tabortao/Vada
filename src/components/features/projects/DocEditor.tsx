/** 项目文档编辑器（v2.29.0）：Markdown 工具栏 / 预览 / 自动保存 / 草稿 / 版本 / 关联任务 */

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bold,
  BookmarkPlus,
  CheckCircle2,
  Code2,
  Eye,
  Heading2,
  History,
  ImagePlus,
  Italic,
  List,
  Loader2,
  Pencil,
  Quote,
  RotateCcw,
  Table2,
  X,
} from "lucide-react";
import { open } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import { DocVersionsDialog } from "@/components/features/projects/DocVersionsDialog";
import { DocTaskLinks } from "@/components/features/projects/DocTaskLinks";
import { useProjectDoc } from "@/hooks/useProjectDocs";
import { useDocAutosave, type DocSaveStatus } from "@/hooks/useDocAutosave";
import { useUploadAttachment } from "@/hooks/useAttachments";
import { insertSnippet, prefixLine, wrapSelection, type TextEdit } from "@/lib/docEditor";
import { renderDocMarkdown } from "@/lib/docMarkdown";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import type { ProjectDoc } from "@/types/projectDoc";
import type { Task } from "@/types/task";

interface Props {
  doc: ProjectDoc;
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
}

export function DocEditor({ doc, tasks, onOpenTask }: Props) {
  const autosave = useDocAutosave(doc);
  const { refetch } = useProjectDoc(doc.id);
  const upload = useUploadAttachment();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [versionsOpen, setVersionsOpen] = useState(false);

  const rendered = useMemo(() => renderDocMarkdown(autosave.content), [autosave.content]);

  const applyEdit = (edit: (text: string, start: number, end: number) => TextEdit) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? autosave.content.length;
    const end = el?.selectionEnd ?? autosave.content.length;
    const result = edit(autosave.content, start, end);
    autosave.changeContent(result.text);
    window.requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(result.cursor, result.cursor);
    });
  };

  const handleUploadImage = async () => {
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [
        { name: "图片", extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"] },
      ],
    });
    if (!selected || Array.isArray(selected)) return;
    const attachment = await upload.mutateAsync({
      project_id: doc.project_id,
      task_id: null,
      source_path: selected,
      category: "doc",
    });
    const filePath = attachment.absolute_path.replace(/\\/g, "/");
    const dest = /\s/.test(filePath) ? `<${filePath}>` : filePath;
    const snippet = `![${attachment.file_name}](${dest})`;
    applyEdit((text, start) => insertSnippet(text, start, snippet));
  };

  const handleReloadServer = async () => {
    const result = await refetch();
    if (result.data) autosave.applyServerDoc(result.data);
  };

  return (
    <div className="flex min-w-0 flex-col" data-testid="doc-editor">
      {/* 标题行（v2.37.1：清爽顶栏，去盒中盒边框堆叠） */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border/50 px-4 py-2.5">
        <input
          value={autosave.title}
          onChange={(e) => autosave.changeTitle(e.target.value)}
          placeholder="未命名页面"
          className="min-w-[160px] flex-1 bg-transparent text-base font-medium outline-none placeholder:text-muted-foreground"
          data-testid="doc-title-input"
        />
        <SaveStatus status={autosave.status} lastSavedAt={autosave.lastSavedAt} />
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={() => void autosave.saveVersion()}
            disabled={autosave.status === "saving"}
            data-testid="doc-save-version"
            title="立即保存并生成版本快照"
          >
            <BookmarkPlus className="mr-1 h-3 w-3" />
            保存版本
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2 text-[11px]"
            onClick={() => setVersionsOpen(true)}
            data-testid="doc-open-versions"
          >
            <History className="mr-1 h-3 w-3" />
            版本记录
          </Button>
          <div className="ml-1 flex rounded-md border border-border p-0.5">
            <button
              type="button"
              onClick={() => setMode("edit")}
              className={cn(
                "flex items-center gap-1 rounded px-2 py-0.5 text-[11px]",
                mode === "edit" ? "bg-primary/10 text-primary" : "text-muted-foreground",
              )}
              data-testid="doc-mode-edit"
            >
              <Pencil className="h-3 w-3" />
              编辑
            </button>
            <button
              type="button"
              onClick={() => setMode("preview")}
              className={cn(
                "flex items-center gap-1 rounded px-2 py-0.5 text-[11px]",
                mode === "preview" ? "bg-primary/10 text-primary" : "text-muted-foreground",
              )}
              data-testid="doc-mode-preview"
            >
              <Eye className="h-3 w-3" />
              预览
            </button>
          </div>
        </div>
      </div>

      {autosave.pendingDraft && (
        <DraftBanner
          draft={autosave.pendingDraft}
          serverMoved={doc.version > autosave.pendingDraft.base_version}
          onRestore={autosave.restoreDraft}
          onDiscard={autosave.discardDraft}
        />
      )}
      {autosave.status === "conflict" && (
        <ConflictBanner
          message={autosave.error}
          onReload={() => void handleReloadServer()}
          onForce={() => void autosave.forceOverwrite()}
        />
      )}
      {autosave.status === "error" && (
        <div
          className="flex items-center gap-2 border-b border-destructive/30 bg-destructive/5 px-3 py-2 text-[11px] text-destructive"
          data-testid="doc-save-error"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1 truncate" title={autosave.error ?? undefined}>
            保存失败：{autosave.error}
          </span>
          <Button variant="outline" size="sm" className="h-6 px-2 text-[11px]" onClick={() => void autosave.save()}>
            重试
          </Button>
        </div>
      )}

      {mode === "edit" && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-border/40 bg-secondary/20 px-3 py-1.5">
          <ToolButton title="二级标题" onClick={() => applyEdit((t, s) => prefixLine(t, s, "## "))} testId="doc-tool-heading">
            <Heading2 className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            title="加粗"
            onClick={() => applyEdit((t, s, e) => wrapSelection(t, s, e, "**", "**", "加粗文字"))}
            testId="doc-tool-bold"
          >
            <Bold className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            title="斜体"
            onClick={() => applyEdit((t, s, e) => wrapSelection(t, s, e, "*", "*", "斜体文字"))}
            testId="doc-tool-italic"
          >
            <Italic className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton title="无序列表" onClick={() => applyEdit((t, s) => prefixLine(t, s, "- "))} testId="doc-tool-list">
            <List className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton title="引用" onClick={() => applyEdit((t, s) => prefixLine(t, s, "> "))} testId="doc-tool-quote">
            <Quote className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            title="表格"
            onClick={() =>
              applyEdit((t, s) =>
                insertSnippet(t, s, "\n| 项目 | 说明 |\n| --- | --- |\n|  |  |\n"),
              )
            }
            testId="doc-tool-table"
          >
            <Table2 className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            title="代码块"
            onClick={() => applyEdit((t, s, e) => wrapSelection(t, s, e, "```\n", "\n```", "代码"))}
            testId="doc-tool-code"
          >
            <Code2 className="h-3.5 w-3.5" />
          </ToolButton>
          <ToolButton
            title="上传图片"
            onClick={() => void handleUploadImage()}
            testId="doc-tool-image"
          >
            {upload.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" />
            )}
          </ToolButton>
          <span className="ml-auto text-[10px] text-muted-foreground">
            Markdown · 支持标题 / 列表 / 图片 / 表格
          </span>
        </div>
      )}

      <div className="min-h-[360px] flex-1 px-4 py-3">
        {mode === "edit" ? (
          <textarea
            ref={textareaRef}
            value={autosave.content}
            onChange={(e) => autosave.changeContent(e.target.value)}
            placeholder={"# 交付目标\n\n写下本项目的交付范围、验收条件与关键资料…"}
            className="min-h-[360px] w-full resize-y bg-transparent font-mono text-xs leading-relaxed outline-none placeholder:text-muted-foreground"
            data-testid="doc-content-input"
          />
        ) : rendered ? (
          <div
            className="markdown-body text-sm"
            data-testid="doc-preview"
            dangerouslySetInnerHTML={{ __html: rendered }}
          />
        ) : (
          <p className="py-8 text-center text-xs text-muted-foreground" data-testid="doc-preview-empty">
            还没有内容，切回编辑模式开始书写
          </p>
        )}
      </div>

      <div className="border-t border-border/40 bg-secondary/10 px-3 py-2">
        <DocTaskLinks docId={doc.id} tasks={tasks} onOpenTask={onOpenTask} />
      </div>

      <DocVersionsDialog
        docId={doc.id}
        open={versionsOpen}
        onOpenChange={setVersionsOpen}
        currentVersion={doc.version}
        hasUnsavedChanges={autosave.isDirty}
        onRestored={autosave.applyServerDoc}
      />
    </div>
  );
}

function ToolButton({
  title,
  onClick,
  testId,
  children,
}: {
  title: string;
  onClick: () => void;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-6 w-6"
      onClick={onClick}
      title={title}
      data-testid={testId}
    >
      {children}
    </Button>
  );
}

function SaveStatus({
  status,
  lastSavedAt,
}: {
  status: DocSaveStatus;
  lastSavedAt: string | null;
}) {
  const time = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
    : "";
  if (status === "saving") {
    return (
      <span className="flex items-center gap-1 text-[10px] text-muted-foreground" data-testid="doc-save-status">
        <Loader2 className="h-3 w-3 animate-spin" />
        保存中…
      </span>
    );
  }
  if (status === "dirty") {
    return (
      <span className="flex items-center gap-1 text-[10px] text-muted-foreground" data-testid="doc-save-status">
        <Pencil className="h-3 w-3" />
        待保存…
      </span>
    );
  }
  if (status === "conflict") {
    return (
      <span className="flex items-center gap-1 text-[10px] text-destructive" data-testid="doc-save-status">
        <AlertTriangle className="h-3 w-3" />
        版本冲突
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="flex items-center gap-1 text-[10px] text-destructive" data-testid="doc-save-status">
        <AlertTriangle className="h-3 w-3" />
        保存失败
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 text-[10px] text-success" data-testid="doc-save-status">
      <CheckCircle2 className="h-3 w-3" />
      已保存{time ? ` · ${time}` : ""}
    </span>
  );
}

function DraftBanner({
  draft,
  serverMoved,
  onRestore,
  onDiscard,
}: {
  draft: { saved_at: string };
  serverMoved: boolean;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 border-b border-primary/30 bg-primary/5 px-3 py-2 text-[11px] text-primary"
      data-testid="doc-draft-banner"
    >
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span className="flex-1">
        发现本地草稿（{formatDateTime(draft.saved_at)}），与服务器内容不同。
        {serverMoved && " 服务端已更新，恢复后保存可能需要处理冲突。"}
      </span>
      <Button variant="outline" size="sm" className="h-6 px-2 text-[11px]" onClick={onRestore} data-testid="doc-draft-restore">
        恢复草稿
      </Button>
      <Button variant="ghost" size="sm" className="h-6 px-2 text-[11px]" onClick={onDiscard} data-testid="doc-draft-discard">
        <X className="mr-1 h-3 w-3" />
        丢弃
      </Button>
    </div>
  );
}

function ConflictBanner({
  message,
  onReload,
  onForce,
}: {
  message: string | null;
  onReload: () => void;
  onForce: () => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 border-b border-destructive/30 bg-destructive/5 px-3 py-2 text-[11px] text-destructive"
      data-testid="doc-conflict-banner"
    >
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span className="flex-1" title={message ?? undefined}>
        {message ?? "文档已在其他窗口更新"}
      </span>
      <Button variant="outline" size="sm" className="h-6 px-2 text-[11px]" onClick={onReload} data-testid="doc-conflict-reload">
        <RotateCcw className="mr-1 h-3 w-3" />
        重新加载服务端
      </Button>
      <Button variant="destructive" size="sm" className="h-6 px-2 text-[11px]" onClick={onForce} data-testid="doc-conflict-force">
        保留我的修改
      </Button>
    </div>
  );
}
