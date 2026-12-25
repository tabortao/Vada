/**
 * 项目备忘录面板（v2.2.8，由「备注」改名而来）
 *
 * 朋友圈样式：
 * - 按创建时间倒序，以年、月分组（YYYY 年 MM 月）
 * - 支持文字 + 任意附件（图片、PDF、Word 等）
 * - 图片网格展示（3 列），单图大图，点击放大预览
 * - 非图片附件显示文件图标 + 文件名，双击打开所在文件夹
 * - 上传附件到项目「备忘录」文件夹（category="memo"）
 *
 * 数据流：
 * - 备忘录列表：useProjectNoteList
 * - 附件：useAttachmentList({ project_id, category: "memo" })
 * - 创建：先上传附件 → 收集 attachment_id → 创建备忘录（content = JSON）
 * - 删除：先删除关联附件 → 再删除备忘录
 */
import { useEffect, useMemo, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  FileText,
  ImagePlus,
  Send,
  Trash2,
  X,
  Pencil,
  Check,
  FolderOpen,
  File as FileIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useProjectNoteList,
  useCreateProjectNote,
  useDeleteProjectNote,
} from "@/hooks/useProjectNotes";
import {
  useAttachmentList,
  useUploadAttachment,
  useDeleteAttachment,
  useOpenAttachment,
  useOpenAttachmentLocation,
  useRenameAttachment,
} from "@/hooks/useAttachments";
import { parseNoteContent, serializeNoteContent } from "@/lib/noteContent";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { utilOpen } from "@/lib/system";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import type { ProjectNote } from "@/types/projectNote";
import type { Attachment } from "@/types/attachment";

interface Props {
  projectId: string;
}

/** 年月分组 */
interface NoteGroup {
  label: string;
  notes: ProjectNote[];
}

/** 简易图片检测：基于常见图片扩展名（v2.2.8：避免非图片文件在预览区显示裂图） */
function isImageFileName(path: string): boolean {
  return /\.(png|jpe?g|gif|bmp|webp|svg|ico)$/i.test(path);
}

/** 取路径最后一段作为文件名（去掉目录，仅用于待上传列表的文字提示） */
function fileNameOf(path: string): string {
  const m = /[\\/]([^\\/]+)$/.exec(path);
  return m ? m[1] : path;
}

/** 按年月分组（倒序：最新在前，组内按创建时间倒序） */
function groupByYearMonth(notes: ProjectNote[]): NoteGroup[] {
  const map = new Map<string, NoteGroup>();
  for (const n of notes) {
    const d = new Date(n.created_at);
    if (isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
    if (!map.has(key)) {
      map.set(key, {
        label: `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`,
        notes: [],
      });
    }
    map.get(key)!.notes.push(n);
  }
  // 按年月数值倒序（避免字符串排序把「12 月」排在「7 月」之后）
  const entries = Array.from(map.entries()).sort(([a], [b]) => {
    const [ay, am] = a.split("-").map(Number);
    const [by, bm] = b.split("-").map(Number);
    return by - ay || bm - am;
  });
  return entries.map(([, g]) => ({
    label: g.label,
    notes: [...g.notes].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
  }));
}

export function ProjectNotesPanel({ projectId }: Props) {
  const { data: notes = [] } = useProjectNoteList({ project_id: projectId });
  const { data: allAttachments = [] } = useAttachmentList({
    project_id: projectId,
    category: "memo",
  });
  const createNote = useCreateProjectNote();
  const deleteNote = useDeleteProjectNote();
  const uploadAttachment = useUploadAttachment();
  const deleteAttachment = useDeleteAttachment();
  const openAttachment = useOpenAttachment();
  const openAttachmentLocation = useOpenAttachmentLocation();
  const renameAttachment = useRenameAttachment();
  // v2.3.0：全局自定义确认对话框
  const confirm = useConfirm();
  // v2.2.8：备忘录内的附件 inline 重命名状态
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  /** v2.2.8：备忘录内附件重命名 + 删除 handler（含用户确认 + 物理文件一并删除） */
  const handleRename = async () => {
    if (!renamingId) return;
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    try {
      await renameAttachment.mutateAsync({ id: renamingId, newName: trimmed });
      setRenamingId(null);
      setRenameValue("");
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("重命名失败:", e);
    }
  };
  /**
   * v2.3.0：删除备忘录附件前必须弹确认对话框（防误删）。
   *
   * 用全局自定义 ConfirmDialog（精美 UI + 危险变体红色高亮）替代 OS 默认对话框。
   * 用户必须点红色「确认删除」按钮才会执行。
   */
  const handleDeleteAttachment = async (a: Attachment) => {
    const ok = await confirm({
      title: "删除附件",
      description: `确定删除附件「${a.file_name}」？\n\n磁盘文件将一并删除，此操作不可撤销。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    try {
      await deleteAttachment.mutateAsync(a.id);
      // 若正在重命名该项，退出编辑
      if (renamingId === a.id) {
        setRenamingId(null);
        setRenameValue("");
      }
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("删除附件失败:", e);
    }
  };

  const [text, setText] = useState("");
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  // 前端过滤 category="memo"（兜底，确保后端未过滤时也正确）
  const memoAttachments = useMemo(
    () => allAttachments.filter((a) => a.category === "memo"),
    [allAttachments]
  );
  // 附件 ID → Attachment 映射
  const attachmentMap = useMemo(() => {
    const m = new Map<string, Attachment>();
    for (const a of memoAttachments) m.set(a.id, a);
    return m;
  }, [memoAttachments]);

  const groups = useMemo(() => groupByYearMonth(notes), [notes]);

  // Esc 关闭灯箱
  useEffect(() => {
    if (!lightboxSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxSrc(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxSrc]);

  /** 选择附件（Tauri 文件选择器，任意类型） */
  const handlePickAttachments = async () => {
    const selected = await open({ multiple: true, directory: false });
    if (!selected) return;
    const paths = Array.isArray(selected) ? selected : [selected];
    setSelectedPaths((prev) => [...prev, ...paths]);
  };

  /** 移除已选附件 */
  const removeSelectedPath = (idx: number) => {
    setSelectedPaths((prev) => prev.filter((_, i) => i !== idx));
  };

  /** 发布备忘录：先上传附件，再创建备忘录 */
  const handlePublish = async () => {
    const trimmed = text.trim();
    if (!trimmed && selectedPaths.length === 0) return;
    setUploading(true);
    try {
      const imageIds: string[] = [];
      for (const path of selectedPaths) {
        const att = await uploadAttachment.mutateAsync({
          project_id: projectId,
          task_id: null,
          source_path: path,
          category: "memo",
        });
        imageIds.push(att.id);
      }
      const content = serializeNoteContent(trimmed, imageIds);
      await createNote.mutateAsync({ project_id: projectId, content });
      setText("");
      setSelectedPaths([]);
    } finally {
      setUploading(false);
    }
  };

  /** 删除备忘录（同时删除关联附件） */
  const handleDelete = async (note: ProjectNote) => {
    const { images } = parseNoteContent(note.content);
    const desc =
      images.length > 0
        ? `此备忘录关联 ${images.length} 个附件，将一并删除。\n\n此操作不可撤销。`
        : "此操作不可撤销。";
    const ok = await confirm({
      title: "删除备忘录",
      description: desc,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    for (const id of images) {
      try {
        await deleteAttachment.mutateAsync(id);
      } catch {
        // 附件可能已删除，忽略
      }
    }
    await deleteNote.mutateAsync(note.id);
  };

  /**
   * v2.2.9 修正：改用 utilOpen（后端 util_open 命令）打开附件。
   *
   * 此前使用 @tauri-apps/plugin-shell 的 open()，Tauri 2.x 默认 scope 仅允许
   * http/https/mailto 等 URL 协议，本地路径（如 D:\Projects\...）会被静默拒绝，
   * 不抛错也不执行，导致用户双击附件没反应。
   * 「打开所在位置」功能由单独的 📂 按钮承担。
   */
  const handleOpenAttachment = async (a: Attachment) => {
    try {
      const path = await openAttachment.mutateAsync(a.id);
      await utilOpen(path);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("打开附件失败:", e);
    }
  };

  /** v2.2.8：📂 按钮 — 在文件管理器中打开附件所在文件夹并选中文件 */
  const handleOpenLocation = async (a: Attachment) => {
    try {
      await openAttachmentLocation.mutateAsync(a.id);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("打开所在位置失败:", e);
    }
  };

  return (
    <div className="space-y-4" data-testid="project-memo-panel">
      {/* 添加备忘录区域（v2.37.1：动态发布卡片质感） */}
      <div className="rounded-xl border border-border/60 bg-card p-4 shadow-sm transition-colors focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="记录项目重要事件、会议决策、甲方决策等..."
          rows={3}
          className="w-full resize-none rounded-lg border border-border/50 bg-secondary/20 px-3 py-2 text-sm outline-none transition-colors focus:border-primary/50 focus:bg-background"
          data-testid="memo-input"
        />
        {selectedPaths.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {selectedPaths.map((p, idx) => {
              const isImg = isImageFileName(p);
              return (
                <div
                  key={idx}
                  className="relative flex items-center gap-1.5 rounded border border-border bg-muted/30 pl-1 pr-1.5"
                  data-testid={`memo-selected-file-${idx}`}
                >
                  {isImg ? (
                    <img
                      src={convertFileSrc(p)}
                      alt={fileNameOf(p)}
                      className="h-8 w-8 rounded object-contain"
                    />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded bg-muted text-muted-foreground">
                      <FileIcon className="h-4 w-4" />
                    </span>
                  )}
                  <span className="max-w-[120px] truncate text-[11px] text-muted-foreground">
                    {fileNameOf(p)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeSelectedPath(idx)}
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground"
                    title="移除"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <div className="mt-3 flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-[11px]"
            onClick={handlePickAttachments}
            disabled={uploading}
          >
            <ImagePlus className="mr-1 h-3.5 w-3.5" />
            添加附件
          </Button>
          <Button
            size="sm"
            className="h-8 rounded-full px-4 text-[11px]"
            onClick={handlePublish}
            disabled={uploading || (!text.trim() && selectedPaths.length === 0)}
            data-testid="memo-publish"
          >
            <Send className="mr-1 h-3.5 w-3.5" />
            {uploading ? "发布中…" : "发布"}
          </Button>
        </div>
      </div>

      {/* 备忘录列表 */}
      {groups.length === 0 ? (
        <div
          className="rounded-xl border border-dashed border-border/70 bg-secondary/10 px-6 py-10 text-center"
          data-testid="memo-empty"
        >
          <div className="text-xs font-medium">还没有备忘录</div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            在上方输入框记录第一条吧
          </div>
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.label} data-testid={`memo-group-${g.label}`}>
            <div className="sticky top-0 z-10 border-b border-border bg-background/95 py-1.5 text-sm font-medium backdrop-blur">
              {g.label}
            </div>
            <div className="space-y-3 py-3">
              {g.notes.map((note) => {
                const { text: noteText, images } = parseNoteContent(note.content);
                return (
                  <MemoCard
                    key={note.id}
                    note={note}
                    text={noteText}
                    imageIds={images}
                    attachmentMap={attachmentMap}
                    onDelete={() => handleDelete(note)}
                    onImageClick={(src) => setLightboxSrc(src)}
                    onOpenAttachment={handleOpenAttachment}
                    onOpenLocation={handleOpenLocation}
                    renamingId={renamingId}
                    renameValue={renameValue}
                    onStartRename={(id, name) => {
                      setRenamingId(id);
                      setRenameValue(name);
                    }}
                    onRenameChange={setRenameValue}
                    onSubmitRename={handleRename}
                    onCancelRename={() => {
                      setRenamingId(null);
                      setRenameValue("");
                    }}
                    onDeleteAttachment={handleDeleteAttachment}
                    renamePending={renameAttachment.isPending}
                    deletePending={deleteAttachment.isPending}
                    openLocationPending={openAttachmentLocation.isPending}
                  />
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* 图片灯箱 */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/70 backdrop-blur-sm"
          onClick={() => setLightboxSrc(null)}
          data-testid="memo-lightbox"
        >
          <button
            type="button"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-card/80 text-foreground hover:bg-card"
            onClick={() => setLightboxSrc(null)}
            title="关闭 (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={convertFileSrc(lightboxSrc)}
            alt="预览"
            className="max-h-[90vh] max-w-[90vw] rounded-md object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            data-testid="memo-lightbox-img"
          />
        </div>
      )}
    </div>
  );
}

/** 单条备忘录卡片（v2.2.8：附件支持重命名/删除 + 📂打开位置） */
function MemoCard({
  note,
  text,
  imageIds,
  attachmentMap,
  onDelete,
  onImageClick,
  onOpenAttachment,
  onOpenLocation,
  renamingId,
  renameValue,
  onStartRename,
  onRenameChange,
  onSubmitRename,
  onCancelRename,
  onDeleteAttachment,
  renamePending,
  deletePending,
  openLocationPending,
}: {
  note: ProjectNote;
  text: string;
  imageIds: string[];
  attachmentMap: Map<string, Attachment>;
  onDelete: () => void;
  onImageClick: (absolutePath: string) => void;
  onOpenAttachment: (a: Attachment) => void;
  onOpenLocation: (a: Attachment) => void;
  renamingId: string | null;
  renameValue: string;
  onStartRename: (id: string, currentName: string) => void;
  onRenameChange: (v: string) => void;
  onSubmitRename: () => void;
  onCancelRename: () => void;
  onDeleteAttachment: (a: Attachment) => void;
  renamePending: boolean;
  deletePending: boolean;
  openLocationPending: boolean;
}) {
  const attachments = imageIds
    .map((id) => attachmentMap.get(id))
    .filter((a): a is Attachment => !!a);
  const imageAttachments = attachments.filter((a) =>
    a.mime_type?.startsWith("image/")
  );
  const fileAttachments = attachments.filter(
    (a) => !a.mime_type?.startsWith("image/")
  );

  return (
    <div
      className="group rounded-xl border border-border/60 bg-card p-3.5 shadow-sm transition-colors hover:border-primary/30"
      data-testid="memo-card"
      data-note-id={note.id}
    >
      {text && (
        <div className="whitespace-pre-wrap text-sm" data-testid="memo-text">
          {text}
        </div>
      )}
      {/* 图片网格（v2.2.8：每张图片 hover 显示重命名/删除按钮） */}
      {imageAttachments.length > 0 && (
        <div
          className={cn(
            "mt-2 grid gap-1",
            imageAttachments.length === 1 ? "grid-cols-1" : "grid-cols-3"
          )}
        >
          {imageAttachments.map((a) => {
            const isRenaming = renamingId === a.id;
            return (
              <div key={a.id} className="group/thumb relative">
                {isRenaming ? (
                  <div className="flex flex-col gap-1">
                    <img
                      src={convertFileSrc(a.absolute_path)}
                      alt={a.file_name}
                      className="h-20 w-full rounded border border-border bg-muted/20 object-contain"
                    />
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => onRenameChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          onSubmitRename();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          onCancelRename();
                        }
                      }}
                      autoFocus
                      onFocus={(e) => e.target.select()}
                      className="w-full rounded border border-primary bg-background px-1 py-0.5 text-[11px] outline-none focus:ring-1 focus:ring-primary"
                    />
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSubmitRename();
                        }}
                        disabled={renamePending || !renameValue.trim()}
                        title="确认"
                      >
                        <Check className="h-3 w-3 text-primary" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCancelRename();
                        }}
                        title="取消"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onImageClick(a.absolute_path)}
                      className="block w-full overflow-hidden rounded border border-border bg-muted/20"
                      data-testid={`memo-img-${a.id}`}
                    >
                      {/*
                                v2.2.9：图片改为 object-contain，完整显示图片 100% 轮廓（不再裁切）。
                                单图保持 max-h-64 限制；多图网格统一 h-20 高度，内容完整可见。
                              */}
                      <img
                        src={convertFileSrc(a.absolute_path)}
                        alt={a.file_name}
                        className={cn(
                          "object-contain",
                          imageAttachments.length === 1
                            ? "max-h-64 w-full"
                            : "h-20 w-full"
                        )}
                      />
                    </button>
                    {/* hover 操作按钮（v2.2.8：+ 📂 打开所在位置） */}
                    <div className="absolute right-1 top-1 flex gap-0.5 opacity-0 transition-opacity group-hover/thumb:opacity-100">
                      <Button
                        variant="secondary"
                        size="icon"
                        className="h-5 w-5 bg-background/80 hover:bg-background"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenLocation(a);
                        }}
                        disabled={openLocationPending}
                        title="打开所在位置"
                      >
                        <FolderOpen className="h-2.5 w-2.5" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="h-5 w-5 bg-background/80 hover:bg-background"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartRename(a.id, a.file_name);
                        }}
                        title="重命名"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="h-5 w-5 bg-background/80 hover:bg-destructive/80"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAttachment(a);
                        }}
                        disabled={deletePending}
                        title="删除"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </Button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      {/* 非图片附件列表（v2.2.8：双击打开 + hover 重命名/删除） */}
      {fileAttachments.length > 0 && (
        <div className="mt-2 space-y-1">
          {fileAttachments.map((a) => {
            const isRenaming = renamingId === a.id;
            return (
              <div key={a.id} className="group/file relative">
                {isRenaming ? (
                  <div className="flex items-center gap-1 rounded px-2 py-1">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => onRenameChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          onSubmitRename();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          onCancelRename();
                        }
                      }}
                      autoFocus
                      onFocus={(e) => e.target.select()}
                      className="flex-1 rounded border border-primary bg-background px-1.5 py-0.5 text-xs outline-none focus:ring-1 focus:ring-primary"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSubmitRename();
                      }}
                      disabled={renamePending || !renameValue.trim()}
                      title="确认"
                    >
                      <Check className="h-3 w-3 text-primary" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCancelRename();
                      }}
                      title="取消"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded px-2 py-1 hover:bg-secondary/40">
                    <button
                      type="button"
                      className="flex flex-1 items-center gap-2 text-left text-xs"
                      onDoubleClick={() => onOpenAttachment(a)}
                      title="双击打开"
                      data-testid={`memo-file-${a.id}`}
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium">{a.file_name}</span>
                    </button>
                    {/* hover 操作按钮（v2.2.8：+ 📂 打开所在位置） */}
                    <div className="flex gap-0.5 opacity-0 transition-opacity group-hover/file:opacity-100">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenLocation(a);
                        }}
                        disabled={openLocationPending}
                        title="打开所在位置"
                      >
                        <FolderOpen className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartRename(a.id, a.file_name);
                        }}
                        title="重命名"
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5 text-destructive/70 hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAttachment(a);
                        }}
                        disabled={deletePending}
                        title="删除"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{formatDateTime(note.created_at)}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 opacity-0 group-hover:opacity-100"
          onClick={onDelete}
          data-testid="memo-delete"
          title="删除备忘录"
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
