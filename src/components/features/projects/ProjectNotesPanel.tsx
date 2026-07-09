/**
 * 项目备注面板（v1.9.0）
 *
 * 朋友圈样式：
 * - 按创建时间倒序，以年、月分组（YYYY 年 MM 月）
 * - 支持文字 + 多张图片
 * - 图片网格展示（3 列），单图大图，点击放大预览
 * - 上传图片到项目"备注"文件夹（category="note"）
 *
 * 数据流：
 * - 备注列表：useProjectNoteList
 * - 图片附件：useAttachmentList({ project_id, category: "note" })
 * - 创建：先上传图片 → 收集 attachment_id → 创建备注（content = JSON）
 * - 删除：先删除关联图片附件 → 再删除备注
 */
import { useEffect, useMemo, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { ImagePlus, Send, Trash2, X } from "lucide-react";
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
    category: "note",
  });
  const createNote = useCreateProjectNote();
  const deleteNote = useDeleteProjectNote();
  const uploadAttachment = useUploadAttachment();
  const deleteAttachment = useDeleteAttachment();

  const [text, setText] = useState("");
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  // 前端过滤 category="note"（兜底，确保后端未过滤时也正确）
  const noteAttachments = useMemo(
    () => allAttachments.filter((a) => a.category === "note"),
    [allAttachments]
  );
  // 附件 ID → Attachment 映射
  const attachmentMap = useMemo(() => {
    const m = new Map<string, Attachment>();
    for (const a of noteAttachments) m.set(a.id, a);
    return m;
  }, [noteAttachments]);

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

  /** 选择图片（Tauri 文件选择器） */
  const handlePickImages = async () => {
    const selected = await open({ multiple: true, directory: false });
    if (!selected) return;
    const paths = Array.isArray(selected) ? selected : [selected];
    setSelectedPaths((prev) => [...prev, ...paths]);
  };

  /** 移除已选图片 */
  const removeSelectedPath = (idx: number) => {
    setSelectedPaths((prev) => prev.filter((_, i) => i !== idx));
  };

  /** 发布备注：先上传图片，再创建备注 */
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
          category: "note",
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

  /** 删除备注（同时删除关联图片） */
  const handleDelete = async (note: ProjectNote) => {
    if (!confirm("确定删除这条备注？关联的图片也将被删除。")) return;
    const { images } = parseNoteContent(note.content);
    for (const id of images) {
      try {
        await deleteAttachment.mutateAsync(id);
      } catch {
        // 图片可能已删除，忽略
      }
    }
    await deleteNote.mutateAsync(note.id);
  };

  return (
    <div className="space-y-4" data-testid="project-notes-panel">
      {/* 添加备注区域 */}
      <div className="rounded-lg border border-border bg-card p-3">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="记录一条备注..."
          rows={3}
          className="w-full resize-none rounded border border-border bg-background px-2 py-1.5 text-sm outline-none focus:ring-1 focus:ring-primary"
          data-testid="note-input"
        />
        {selectedPaths.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {selectedPaths.map((p, idx) => (
              <div key={idx} className="relative">
                <img
                  src={convertFileSrc(p)}
                  alt={`待上传 ${idx + 1}`}
                  className="h-16 w-16 rounded border border-border object-cover"
                  data-testid={`note-selected-img-${idx}`}
                />
                <button
                  type="button"
                  onClick={() => removeSelectedPath(idx)}
                  className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-destructive-foreground"
                  title="移除"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="mt-2 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePickImages}
            disabled={uploading}
          >
            <ImagePlus className="mr-1 h-3.5 w-3.5" />
            添加图片
          </Button>
          <Button
            size="sm"
            onClick={handlePublish}
            disabled={uploading || (!text.trim() && selectedPaths.length === 0)}
            data-testid="note-publish"
          >
            <Send className="mr-1 h-3.5 w-3.5" />
            {uploading ? "发布中…" : "发布"}
          </Button>
        </div>
      </div>

      {/* 备注列表 */}
      {groups.length === 0 ? (
        <div
          className="py-8 text-center text-sm text-muted-foreground"
          data-testid="note-empty"
        >
          还没有备注，在上方输入框记录第一条吧
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.label} data-testid={`note-group-${g.label}`}>
            <div className="sticky top-0 z-10 border-b border-border bg-background/95 py-1.5 text-sm font-medium backdrop-blur">
              {g.label}
            </div>
            <div className="space-y-3 py-3">
              {g.notes.map((note) => {
                const { text: noteText, images } = parseNoteContent(note.content);
                return (
                  <NoteCard
                    key={note.id}
                    note={note}
                    text={noteText}
                    imageIds={images}
                    attachmentMap={attachmentMap}
                    onDelete={() => handleDelete(note)}
                    onImageClick={(src) => setLightboxSrc(src)}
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
          data-testid="note-lightbox"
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
            data-testid="note-lightbox-img"
          />
        </div>
      )}
    </div>
  );
}

/** 单条备注卡片 */
function NoteCard({
  note,
  text,
  imageIds,
  attachmentMap,
  onDelete,
  onImageClick,
}: {
  note: ProjectNote;
  text: string;
  imageIds: string[];
  attachmentMap: Map<string, Attachment>;
  onDelete: () => void;
  onImageClick: (absolutePath: string) => void;
}) {
  const imageAttachments = imageIds
    .map((id) => attachmentMap.get(id))
    .filter(
      (a): a is Attachment => !!a && (a.mime_type?.startsWith("image/") ?? false)
    );

  return (
    <div
      className="group rounded-lg border border-border bg-card p-3"
      data-testid="note-card"
    >
      {text && (
        <div className="whitespace-pre-wrap text-sm" data-testid="note-text">
          {text}
        </div>
      )}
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
              data-testid={`note-img-${a.id}`}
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
      <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{formatDateTime(note.created_at)}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 opacity-0 group-hover:opacity-100"
          onClick={onDelete}
          data-testid="note-delete"
          title="删除备注"
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
