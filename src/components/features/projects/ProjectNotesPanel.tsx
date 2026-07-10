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
} from "@/hooks/useAttachments";
import { parseNoteContent, serializeNoteContent } from "@/lib/noteContent";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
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

/** 按年月分组（倒序：最新在前） */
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
  return Array.from(map.values()).sort((a, b) => b.label.localeCompare(a.label));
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
    if (!confirm("确定删除这条备忘录？关联的附件也将被删除。")) return;
    const { images } = parseNoteContent(note.content);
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
   * v2.2.8 修正：统一用系统默认程序打开附件（双击 = 直接打开文件，和原 AttachmentPanel 行为一致）。
   * 「打开所在位置」功能由单独的 📂 按钮承担。
   */
  const handleOpenAttachment = async (a: Attachment) => {
    try {
      const path = await openAttachment.mutateAsync(a.id);
      const { open: shellOpen } = await import("@tauri-apps/plugin-shell");
      await shellOpen(path);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("打开附件失败:", e);
    }
  };

  return (
    <div className="space-y-4" data-testid="project-memo-panel">
      {/* 添加备忘录区域 */}
      <div className="rounded-lg border border-border bg-card p-3">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="记录项目重要事件、会议决策、甲方决策等..."
          rows={3}
          className="w-full resize-none rounded border border-border bg-background px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-primary"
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
                      className="h-8 w-8 rounded object-cover"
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
        <div className="mt-2 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePickAttachments}
            disabled={uploading}
          >
            <ImagePlus className="mr-1 h-3.5 w-3.5" />
            添加附件
          </Button>
          <Button
            size="sm"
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
          className="py-8 text-center text-sm text-muted-foreground"
          data-testid="memo-empty"
        >
          还没有备忘录，在上方输入框记录第一条吧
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
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm"
          onClick={() => setLightboxSrc(null)}
          data-testid="memo-lightbox"
        >
          <button
            type="button"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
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

/** 单条备忘录卡片 */
function MemoCard({
  note,
  text,
  imageIds,
  attachmentMap,
  onDelete,
  onImageClick,
  onOpenAttachment,
}: {
  note: ProjectNote;
  text: string;
  imageIds: string[];
  attachmentMap: Map<string, Attachment>;
  onDelete: () => void;
  onImageClick: (absolutePath: string) => void;
  onOpenAttachment: (a: Attachment) => void;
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
      className="group rounded-lg border border-border bg-card p-3"
      data-testid="memo-card"
    >
      {text && (
        <div className="whitespace-pre-wrap text-sm" data-testid="memo-text">
          {text}
        </div>
      )}
      {/* 图片网格 */}
      {imageAttachments.length > 0 && (
        <div
          className={cn(
            "mt-2 grid gap-1",
            imageAttachments.length === 1 ? "grid-cols-1" : "grid-cols-3"
          )}
        >
          {imageAttachments.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onImageClick(a.absolute_path)}
              className="overflow-hidden rounded border border-border"
              data-testid={`memo-img-${a.id}`}
            >
              <img
                src={convertFileSrc(a.absolute_path)}
                alt={a.file_name}
                className={cn(
                  "object-cover",
                  imageAttachments.length === 1
                    ? "max-h-64 w-full"
                    : "h-20 w-full"
                )}
              />
            </button>
          ))}
        </div>
      )}
      {/* 非图片附件列表（v2.2.8：双击直接打开文件，与原 AttachmentPanel 行为一致） */}
      {fileAttachments.length > 0 && (
        <div className="mt-2 space-y-1">
          {fileAttachments.map((a) => (
            <button
              key={a.id}
              type="button"
              className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-secondary/40"
              onDoubleClick={() => onOpenAttachment(a)}
              title="双击打开"
              data-testid={`memo-file-${a.id}`}
            >
              <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">{a.file_name}</span>
            </button>
          ))}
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
