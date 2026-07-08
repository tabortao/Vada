import { useEffect, useState } from "react";
import { FileText, Trash2, Upload, FolderOpen, Image as ImageIcon, X } from "lucide-react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { convertFileSrc } from "@tauri-apps/api/core";
import { utilOpen } from "@/lib/system";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { open } from "@tauri-apps/plugin-dialog";
import {
  useAttachmentList,
  useDeleteAttachment,
  useOpenAttachment,
  useUploadAttachment,
} from "@/hooks/useAttachments";
import { ATTACHMENT_CATEGORIES, formatFileSize } from "@/types/attachment";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

interface Props {
  /** 项目 ID（必填） */
  projectId: string;
  /** 任务 ID（可选，用于 task 分类自动推断） */
  taskId?: string | null;
  /** 自定义类名 */
  className?: string;
  /** 标题 */
  title?: string;
  /**
   * 是否只读（隐藏上传 / 删除按钮 + 拖拽监听）
   * v1.5.0：任务详情面板使用只读模式，编辑/上传入口改到 TaskFormDialog
   */
  readonly?: boolean;
}

/**
 * 附件列表面板
 *
 * 提供：
 * - 上传按钮（调用 Tauri 文件选择器）—— readonly 模式下隐藏
 * - 拖拽上传（Tauri 原生 drag-drop 事件，接收文件路径）—— readonly 模式下隐藏
 * - 分类选择（reference / task / weekly / monthly / other）—— readonly 模式下隐藏
 * - 附件列表（文件名 / 大小 / 分类 / 时间 / 删除）—— readonly 模式下隐藏删除
 * - 双击用系统默认工具打开（图片查看器 / Word / PDF）
 */
/**
 * 附件缩略图（支持图片预览 + 加载失败回退占位）
 *
 * - 图片附件：用 `convertFileSrc` 渲染本地文件为 32×32 缩略图
 * - 加载失败（文件损坏 / 被删除 / scope 拒绝）：自动回退到预留占位图标
 * - 非图片附件：渲染文件图标
 */
function AttachmentThumbnail({
  isImage,
  thumbSrc,
  fileName,
  onClick,
}: {
  isImage: boolean;
  thumbSrc: string | null;
  fileName: string;
  /** 单击缩略图回调（图片 => 灯箱预览）；非图片附件忽略 */
  onClick?: () => void;
}) {
  const [imgError, setImgError] = useState(false);
  if (isImage && thumbSrc && !imgError) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex-shrink-0 rounded-sm border border-transparent transition-colors hover:border-primary focus:outline-none focus:ring-2 focus:ring-primary"
        title="单击放大预览 / 双击打开"
      >
        <img
          src={thumbSrc}
          alt={fileName}
          className="h-8 w-8 rounded-sm border border-border object-cover"
          data-testid="attachment-thumb"
          onError={() => setImgError(true)}
        />
      </button>
    );
  }
  // 预留占位：图片加载失败 或 非图片附件
  return (
    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-sm border border-border bg-muted/40 text-muted-foreground">
      {isImage ? (
        <ImageIcon className="h-4 w-4" data-testid="attachment-thumb-fallback" />
      ) : (
        <FileText className="h-4 w-4" />
      )}
    </span>
  );
}

export function AttachmentPanel({
  projectId,
  taskId,
  className,
  title = "项目附件",
  readonly = false,
}: Props) {
  const { data: attachments = [], isLoading } = useAttachmentList({ project_id: projectId });
  const uploadMutation = useUploadAttachment();
  const deleteMutation = useDeleteAttachment();
  const openMutation = useOpenAttachment();

  const [category, setCategory] = useState<string>("reference");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  // 灯箱预览：当前展示的本地图片绝对路径（null = 未打开）
  const [lightboxPath, setLightboxPath] = useState<string | null>(null);

  // Esc 键关闭灯箱
  useEffect(() => {
    if (!lightboxPath) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxPath(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxPath]);

  /** 上传一组文件路径 */
  const uploadPaths = async (paths: string[]) => {
    if (paths.length === 0) return;
    setUploading(true);
    try {
      for (const sourcePath of paths) {
        await uploadMutation.mutateAsync({
          project_id: projectId,
          task_id: taskId ?? null,
          source_path: sourcePath,
          category,
        });
      }
    } finally {
      setUploading(false);
    }
  };

  /** 文件选择器上传 */
  const handlePick = async () => {
    const selected = await open({ multiple: true, directory: false });
    if (!selected) return;
    const paths = Array.isArray(selected) ? selected : [selected];
    await uploadPaths(paths);
  };

  /**
   * 双击用系统默认工具打开附件（图片查看器、Word、PDF 阅读器等）
   * - 后端校验文件存在（已移动 / 删除会报错）
   * - 前端用 plugin-shell 的 open() 调起系统默认应用
   */
  const handleOpen = async (id: string) => {
    try {
      const path = await openMutation.mutateAsync(id);
      // 使用后端 util_open 命令打开（绕过 Tauri plugin-shell 的本地路径 scope 限制）
      await utilOpen(path);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("打开附件失败:", e);
    }
  };

  /** 监听 Tauri 原生拖拽事件（只读模式跳过） */
  useEffect(() => {
    if (readonly) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (cancelled) return;
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setDragOver(true);
        } else if (payload.type === "leave") {
          setDragOver(false);
        } else if (payload.type === "drop") {
          setDragOver(false);
          // payload.paths 是字符串数组
          const paths = (payload as { paths: string[] }).paths;
          if (Array.isArray(paths) && paths.length > 0) {
            void uploadPaths(paths);
          }
        }
      })
      .then((u) => {
        if (cancelled) {
          u();
        } else {
          unlisten = u;
        }
      })
      .catch(() => {
        // 非 Tauri 环境（测试）下忽略
      });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
    // uploadPaths / category 变化不应重启监听
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, taskId, category, readonly]);

  return (
    <>
    <Card
      className={cn(
        "relative overflow-hidden transition-colors",
        dragOver && "ring-2 ring-primary ring-offset-2 ring-offset-background",
        className
      )}
      data-testid="attachment-panel"
    >
      {/* 拖拽提示遮罩 */}
      {dragOver && (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-primary/10"
          data-testid="attachment-drag-overlay"
        >
          <div className="rounded-md bg-background/95 px-4 py-2 text-sm font-medium text-foreground shadow-md">
            松开以上传到「{title}」
          </div>
        </div>
      )}

      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <FolderOpen className="h-4 w-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pb-4">
        {/* 上传栏（只读模式隐藏） */}
        {!readonly && (
          <>
            <div className="flex items-center gap-2">
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="h-8 w-32 text-xs" data-testid="attachment-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ATTACHMENT_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                onClick={handlePick}
                disabled={uploading || uploadMutation.isPending}
                data-testid="attachment-upload"
                className="flex-1"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "上传中…" : "选择文件上传"}
              </Button>
            </div>

            <p className="text-[10px] text-muted-foreground">
              提示：可拖拽文件到面板快速上传
            </p>
          </>
        )}

        {/* 列表 */}
        {isLoading ? (
          <div className="py-4 text-center text-xs text-muted-foreground">加载中…</div>
        ) : attachments.length === 0 ? (
          <div
            className="py-6 text-center text-xs text-muted-foreground"
            data-testid="attachment-empty"
          >
            暂无附件
          </div>
        ) : (
          <div className="space-y-1" data-testid="attachment-list">
            {attachments.map((a) => {
              const isImage = a.mime_type?.startsWith("image/") ?? false;
              // 图片附件用 Tauri convertFileSrc 渲染本地文件为可显示的 URL
              const thumbSrc = isImage ? convertFileSrc(a.absolute_path) : null;
              // 灯箱预览（图片单击）。utilOpen 双击打开时先查询返回路径，灯箱直接用绝对路径。
              const openLightbox = isImage
                ? () => setLightboxPath(a.absolute_path)
                : undefined;
              return (
                <div
                  key={a.id}
                  className="group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary/40"
                  data-testid="attachment-item"
                  onDoubleClick={() => handleOpen(a.id)}
                  title="单击放大预览 / 双击用系统默认工具打开"
                >
                  <AttachmentThumbnail
                    isImage={isImage}
                    thumbSrc={thumbSrc}
                    fileName={a.file_name}
                    onClick={openLightbox}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-xs font-medium">{a.file_name}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span>{formatFileSize(a.file_size)}</span>
                      <span>·</span>
                      <span>{formatDateTime(a.added_at)}</span>
                      {a.category && (
                        <>
                          <span>·</span>
                          <Badge variant="outline" className="h-4 px-1 text-[9px]">
                            {ATTACHMENT_CATEGORIES.find((c) => c.value === a.category)?.label ??
                              a.category}
                          </Badge>
                        </>
                      )}
                    </div>
                  </div>
                  {!readonly && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 opacity-0 group-hover:opacity-100"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteMutation.mutate(a.id);
                      }}
                      disabled={deleteMutation.isPending}
                      data-testid="attachment-delete"
                      title="删除"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
      </Card>
      {/* 图片灯箱（放大预览）— 放在 Card 外部避免 overflow:hidden 截断 */}
      {lightboxPath && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm"
          onClick={() => setLightboxPath(null)}
          data-testid="attachment-lightbox"
        >
          {/* 点击背景关闭；点击图片本身不关闭 */}
          <button
            type="button"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            onClick={() => setLightboxPath(null)}
            title="关闭 (Esc)"
            data-testid="attachment-lightbox-close"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={convertFileSrc(lightboxPath)}
            alt="预览"
            className="max-h-[90vh] max-w-[90vw] rounded-md object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            data-testid="attachment-lightbox-img"
          />
        </div>
      )}
    </>
  );
}
