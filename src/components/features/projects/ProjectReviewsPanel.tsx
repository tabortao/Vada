/**
 * 项目复盘面板（v1.9.0）
 *
 * 功能：
 * - 支持多个复盘记录（标题 + 内容 + 心情 + 可选图片）
 * - 按创建时间倒序展示
 * - 图片网格展示，点击放大预览
 * - 上传图片到项目"复盘"文件夹（category="review"）
 *
 * 数据流：
 * - 复盘列表：useProjectReviewList
 * - 图片附件：useAttachmentList({ project_id, category: "review" })
 * - 创建：先上传图片 → 创建复盘（content = JSON {text, images}）
 * - 删除：先删除关联图片附件 → 再删除复盘
 */
import { useEffect, useMemo, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { ImagePlus, Send, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useProjectReviewList,
  useCreateProjectReview,
  useDeleteProjectReview,
} from "@/hooks/useProjectReviews";
import {
  useAttachmentList,
  useUploadAttachment,
  useDeleteAttachment,
} from "@/hooks/useAttachments";
import { parseNoteContent, serializeNoteContent } from "@/lib/noteContent";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import {
  REVIEW_MOOD_OPTIONS,
  REVIEW_MOOD_LABELS,
} from "@/types/projectReview";
import type { ProjectReview } from "@/types/projectReview";
import type { Attachment } from "@/types/attachment";

interface Props {
  projectId: string;
}

export function ProjectReviewsPanel({ projectId }: Props) {
  const { data: reviews = [] } = useProjectReviewList({ project_id: projectId });
  const { data: allAttachments = [] } = useAttachmentList({
    project_id: projectId,
    category: "review",
  });
  const createReview = useCreateProjectReview();
  const deleteReview = useDeleteProjectReview();
  const uploadAttachment = useUploadAttachment();
  const deleteAttachment = useDeleteAttachment();

  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [mood, setMood] = useState<string>("");
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  // 前端过滤 category="review"
  const reviewAttachments = useMemo(
    () => allAttachments.filter((a) => a.category === "review"),
    [allAttachments]
  );
  const attachmentMap = useMemo(() => {
    const m = new Map<string, Attachment>();
    for (const a of reviewAttachments) m.set(a.id, a);
    return m;
  }, [reviewAttachments]);

  // 倒序：最新在前
  const sortedReviews = useMemo(
    () => [...reviews].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [reviews]
  );

  // Esc 关闭灯箱
  useEffect(() => {
    if (!lightboxSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxSrc(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxSrc]);

  /** 选择图片 */
  const handlePickImages = async () => {
    const selected = await open({ multiple: true, directory: false });
    if (!selected) return;
    const paths = Array.isArray(selected) ? selected : [selected];
    setSelectedPaths((prev) => [...prev, ...paths]);
  };

  const removeSelectedPath = (idx: number) => {
    setSelectedPaths((prev) => prev.filter((_, i) => i !== idx));
  };

  /** 发布复盘 */
  const handlePublish = async () => {
    const trimmedTitle = title.trim();
    const trimmedText = text.trim();
    if (!trimmedTitle && !trimmedText && selectedPaths.length === 0) return;
    setUploading(true);
    try {
      const imageIds: string[] = [];
      for (const path of selectedPaths) {
        const att = await uploadAttachment.mutateAsync({
          project_id: projectId,
          task_id: null,
          source_path: path,
          category: "review",
        });
        imageIds.push(att.id);
      }
      const content = serializeNoteContent(trimmedText, imageIds);
      await createReview.mutateAsync({
        project_id: projectId,
        title: trimmedTitle,
        content,
        mood: mood || null,
      });
      setTitle("");
      setText("");
      setMood("");
      setSelectedPaths([]);
    } finally {
      setUploading(false);
    }
  };

  /** 删除复盘（同时删除关联图片） */
  const handleDelete = async (review: ProjectReview) => {
    if (!confirm("确定删除这条复盘？关联的图片也将被删除。")) return;
    const { images } = parseNoteContent(review.content);
    for (const id of images) {
      try {
        await deleteAttachment.mutateAsync(id);
      } catch {
        // 图片可能已删除
      }
    }
    await deleteReview.mutateAsync(review.id);
  };

  return (
    <div className="space-y-5" data-testid="project-reviews-panel">
      {/* 添加复盘区域（v2.37.1：动态发布卡片质感，聚焦主色微高亮） */}
      <div className="rounded-xl border border-border/60 bg-card p-4 shadow-sm transition-colors focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="复盘标题..."
          className="mb-2 w-full rounded-lg border border-border/50 bg-secondary/20 px-3 py-2 text-sm font-medium outline-none transition-colors focus:border-primary/50 focus:bg-background"
          data-testid="review-title-input"
        />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="复盘内容..."
          rows={3}
          className="w-full resize-none rounded-lg border border-border/50 bg-secondary/20 px-3 py-2 text-sm outline-none transition-colors focus:border-primary/50 focus:bg-background"
          data-testid="review-content-input"
        />
        {/* 心情选择：未选低饱和中性胶囊，仅选中态亮起主色 */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground">心情：</span>
          <button
            type="button"
            onClick={() => setMood("")}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
              mood === ""
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/60 bg-secondary/30 text-muted-foreground hover:bg-secondary/60",
            )}
            data-testid="review-mood-none"
          >
            不选
          </button>
          {REVIEW_MOOD_OPTIONS.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setMood(m.value)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] transition-colors",
                mood === m.value
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border/60 bg-secondary/30 text-muted-foreground hover:bg-secondary/60",
              )}
              data-testid={`review-mood-${m.value}`}
            >
              {m.label}
            </button>
          ))}
        </div>
        {/* 已选图片预览 */}
        {selectedPaths.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {selectedPaths.map((p, idx) => (
              <div key={idx} className="relative">
                <img
                  src={convertFileSrc(p)}
                  alt={`待上传 ${idx + 1}`}
                  className="h-16 w-16 rounded-lg border border-border/60 object-cover"
                  data-testid={`review-selected-img-${idx}`}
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
        {/* 操作栏 */}
        <div className="mt-3 flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-[11px]"
            onClick={handlePickImages}
            disabled={uploading}
          >
            <ImagePlus className="mr-1 h-3.5 w-3.5" />
            添加图片
          </Button>
          <Button
            size="sm"
            className="h-8 rounded-full px-4 text-[11px]"
            onClick={handlePublish}
            disabled={
              uploading ||
              (!title.trim() && !text.trim() && selectedPaths.length === 0)
            }
            data-testid="review-publish"
          >
            <Send className="mr-1 h-3.5 w-3.5" />
            {uploading ? "发布中…" : "发布"}
          </Button>
        </div>
      </div>

      {/* 复盘列表：时间线纵深排列 */}
      {sortedReviews.length === 0 ? (
        <div
          className="rounded-xl border border-dashed border-border/70 bg-secondary/10 px-6 py-10 text-center"
          data-testid="review-empty"
        >
          <div className="text-xs font-medium">还没有复盘记录</div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            在上方记录第一条复盘，沉淀项目经验与心情轨迹
          </div>
        </div>
      ) : (
        <div className="relative space-y-3 border-l border-border/60 pl-5">
          {sortedReviews.map((review) => {
            const { text: reviewText, images } = parseNoteContent(review.content);
            return (
              <div key={review.id} className="relative">
                <span
                  className="absolute -left-[24px] top-4 h-2 w-2 rounded-full bg-primary ring-2 ring-card"
                  aria-hidden
                />
                <ReviewCard
                  review={review}
                  text={reviewText}
                  imageIds={images}
                  attachmentMap={attachmentMap}
                  onDelete={() => handleDelete(review)}
                  onImageClick={(src) => setLightboxSrc(src)}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* 图片灯箱 */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/70 backdrop-blur-sm"
          onClick={() => setLightboxSrc(null)}
          data-testid="review-lightbox"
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
            data-testid="review-lightbox-img"
          />
        </div>
      )}
    </div>
  );
}

/** 单条复盘卡片 */
function ReviewCard({
  review,
  text,
  imageIds,
  attachmentMap,
  onDelete,
  onImageClick,
}: {
  review: ProjectReview;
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
  const moodLabel = review.mood ? REVIEW_MOOD_LABELS[review.mood] : null;

  return (
    <div
      className="group rounded-xl border border-border/60 bg-card p-3.5 shadow-sm transition-colors hover:border-primary/30"
      data-testid="review-card"
      data-review-id={review.id}
    >
      {/* 标题 + 心情 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {review.title && (
            <span className="text-sm font-semibold" data-testid="review-title">
              {review.title}
            </span>
          )}
          {moodLabel && (
            <span className="rounded-full border border-border/60 bg-secondary/40 px-2 py-0.5 text-[10px] text-muted-foreground">
              {moodLabel}
            </span>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 opacity-0 group-hover:opacity-100"
          onClick={onDelete}
          data-testid="review-delete"
          title="删除复盘"
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
      {/* 内容 */}
      {text && (
        <div className="mt-1 whitespace-pre-wrap text-sm" data-testid="review-text">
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
              data-testid={`review-img-${a.id}`}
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
      {/* 时间 */}
      <div className="mt-2 text-[10px] tabular-nums text-muted-foreground">
        {formatDateTime(review.created_at)}
      </div>
    </div>
  );
}
