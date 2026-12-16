import { useEffect, useState, type DragEvent as ReactDragEvent } from "react";
import { toast } from "sonner";
import { FileText, Trash2, Upload, FolderOpen, Image as ImageIcon, X, Pencil, Check, UploadCloud } from "lucide-react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { utilOpen } from "@/lib/system";
import { errorMessage } from "@/lib/errors";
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
  useOpenAttachmentLocation,
  useRenameAttachment,
  useUploadAttachment,
} from "@/hooks/useAttachments";
import { ATTACHMENT_CATEGORIES, formatFileSize, type Attachment } from "@/types/attachment";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { useConfirm } from "@/components/ui/ConfirmDialog";

interface Props {
  /** 项目 ID（必填） */
  projectId: string;
  /** 任务 ID（可选，用于 task 分类自动推断） */
  taskId?: string | null;
  /** 分类过滤（可选）；仅展示该分类的附件，undefined 表示不过滤 */
  category?: string | null;
  /** 自定义类名 */
  className?: string;
  /** 标题 */
  title?: string;
  /**
   * 是否只读（隐藏上传 / 删除按钮 + 拖拽监听）
   * v1.5.0：任务详情面板使用只读模式，编辑/入口改到 TaskFormDialog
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
  category = undefined,
  className,
  title = "项目附件",
  readonly = false,
}: Props) {
  const { data: attachments = [], isLoading } = useAttachmentList({
    project_id: projectId,
    task_id: taskId ?? null,
    category,
  });
  const uploadMutation = useUploadAttachment();
  const deleteMutation = useDeleteAttachment();
  const openMutation = useOpenAttachment();
  const openLocationMutation = useOpenAttachmentLocation();
  const renameMutation = useRenameAttachment();
  const confirm = useConfirm();

  // v2.2.8：当外部传入 category 时锁定为该分类（隐藏分类下拉），否则内部 state 可控
  const [innerCategory, setInnerCategory] = useState<string>("reference");
  const effectiveCategory = category ?? innerCategory;
  const categoryLocked = category != null;
  const [uploading, setUploading] = useState(false);
  // 灯箱预览：当前展示的本地图片绝对路径（null = 未打开）
  const [lightboxPath, setLightboxPath] = useState<string | null>(null);
  // v1.8.0：重命名状态。renamingId 非 null 时该项进入 inline 编辑模式
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  /** 进入重命名模式：填充输入框初值为现 file_name */
  const startRename = (id: string, currentName: string) => {
    setRenamingId(id);
    setRenameValue(currentName);
  };

  /** 提交重命名：调用 mutation，成功后退出编辑模式 */
  const submitRename = async () => {
    if (!renamingId) return;
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    try {
      await renameMutation.mutateAsync({ id: renamingId, newName: trimmed });
      setRenamingId(null);
      setRenameValue("");
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("重命名失败:", e);
    }
  };

  /** 取消重命名 */
  const cancelRename = () => {
    setRenamingId(null);
    setRenameValue("");
  };

  // Esc 键关闭灯箱
  useEffect(() => {
    if (!lightboxPath) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxPath(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxPath]);

  /** 上传一组文件路径（v2.36.0：失败必须 toast 提示，避免"点了没反应"） */
  const uploadPaths = async (paths: string[]) => {
    if (paths.length === 0) return;
    setUploading(true);
    let failed = 0;
    let lastError: unknown = null;
    try {
      for (const sourcePath of paths) {
        try {
          await uploadMutation.mutateAsync({
            project_id: projectId,
            task_id: taskId ?? null,
            source_path: sourcePath,
            category: effectiveCategory,
          });
        } catch (e) {
          failed += 1;
          lastError = e;
          // eslint-disable-next-line no-console
          console.error("上传附件失败:", e);
        }
      }
    } finally {
      setUploading(false);
    }
    if (failed > 0) {
      const prefix = failed === paths.length ? "附件上传失败" : `${failed} 个附件上传失败`;
      toast.error(`${prefix}：${errorMessage(lastError)}`);
    }
  };

  /** 文件选择器上传 */
  const handlePick = async () => {
    try {
      const selected = await open({ multiple: true, directory: false });
      if (!selected) return;
      const paths = Array.isArray(selected) ? selected : [selected];
      await uploadPaths(paths);
    } catch (e) {
      // 选择器本身失败（权限 / 插件异常）也要给用户明确反馈
      toast.error(`打开文件选择器失败：${errorMessage(e)}`);
    }
  };

  /**
   * v2.3.0：删除附件前必须弹确认对话框（防误删）。
   *
   * 用全局自定义 ConfirmDialog（精美 UI + 危险变体红色高亮）替代 OS 默认对话框。
   * 用户误点一下不会直接删除物理文件，必须点红色「确认删除」按钮才会执行。
   */
  const handleDelete = async (a: Attachment) => {
    const ok = await confirm({
      title: "删除附件",
      description: `确定删除附件「${a.file_name}」？\n\n磁盘文件将一并删除，此操作不可撤销。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    try {
      await deleteMutation.mutateAsync(a.id);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("删除附件失败:", e);
    }
  };

  /**
   * v2.2.8 修正：无论图片还是非图片，双击一律用系统默认程序打开文件本身。
   * 打开所在文件夹的功能由旁边的 📂 按钮承担。
   */
  const handleOpen = async (a: Attachment) => {
    try {
      const path = await openMutation.mutateAsync(a.id);
      await utilOpen(path);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("打开附件失败:", e);
    }
  };

  /** 独立按钮：「打开所在位置」（图片/非图片通用，始终可用） */
  const handleOpenLocation = async (a: Attachment) => {
    try {
      await openLocationMutation.mutateAsync(a.id);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("打开所在位置失败:", e);
    }
  };

  /** 监听 Tauri 原生拖拽事件（v1.8.0 已移除）
   *
   * v1.7.0 之前用 `getCurrentWebview().onDragDropEvent` 监听原生文件拖放，
   * 但 Tauri webview 默认 `dragDropEnabled=true` 会拦截 HTML5 drag-and-drop 事件，
   * 导致 KanbanView 看板拖拽失效。v1.8.0 在主窗口禁用了 `dragDropEnabled`，
   * 让 HTML5 拖拽工作；AttachmentPanel 改回"选择文件上传"按钮交互。
   * 后续若需恢复拖拽上传，需用 HTML5 File API + 临时文件方案。
   */

  /** v2.37.1：HTML5 拖入文件（Tauri WebView 中部分 File 带本地 path，可直传） */
  const handleDropFiles = async (e: ReactDragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const files = Array.from(e.dataTransfer?.files ?? []);
    const paths: string[] = [];
    for (const f of files) {
      const maybePath = (f as File & { path?: string }).path;
      if (maybePath) paths.push(maybePath);
    }
    if (paths.length === 0) {
      if (files.length > 0) {
        toast.error("无法读取拖入文件路径，请点击上传按钮选择文件");
      }
      return;
    }
    await uploadPaths(paths);
  };

  /** 极简浮层遮罩（多主题：跟随 foreground/card 变量，不写死黑白色） */
  const lightboxOverlay = "bg-foreground/70 backdrop-blur-sm";

  return (
    <>
    <Card
      className={cn(
        "relative border-border/60 shadow-sm transition-colors",
        className
      )}
      data-testid="attachment-panel"
    >
      <CardHeader className="flex-row items-center justify-between space-y-0 px-4 pb-2 pt-3">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <FolderOpen className="h-4 w-4" />
          {title}
        </CardTitle>
        {/* v2.37.1：紧凑「+ 上传附件」按钮收进标题栏，不再通栏巨型长条 */}
        {!readonly && (
          <div className="flex items-center gap-1.5">
            {!categoryLocked && (
              <Select value={effectiveCategory} onValueChange={setInnerCategory}>
                <SelectTrigger className="h-7 w-28 text-[11px]" data-testid="attachment-category">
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
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={handlePick}
              disabled={uploading || uploadMutation.isPending}
              data-testid="attachment-upload"
              className="h-7 gap-1 rounded-full px-2.5 text-[11px]"
            >
              <Upload className="h-3 w-3" />
              {uploading ? "上传中…" : "上传附件"}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3 px-4 pb-4 pt-0">
        {/* 列表 */}
        {isLoading ? (
          <div className="py-4 text-center text-xs text-muted-foreground">加载中…</div>
        ) : attachments.length === 0 ? (
          !readonly ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => void handlePick()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  void handlePick();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(e) => void handleDropFiles(e)}
              data-testid="attachment-dropzone"
              className="flex min-h-[100px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border/80 bg-secondary/20 text-center transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <UploadCloud className="h-5 w-5 text-muted-foreground/70" />
              <div className="text-xs text-muted-foreground">
                <span data-testid="attachment-empty">暂无附件</span>，点击或拖入文件上传
              </div>
              <div className="text-[10px] text-muted-foreground/70">
                支持多选
                {taskId ? " · 也可 Ctrl+V 粘贴图片" : ""}
                {" · "}
                {ATTACHMENT_CATEGORIES.find((c) => c.value === effectiveCategory)?.label ??
                  effectiveCategory}
              </div>
            </div>
          ) : (
            <div
              className="py-6 text-center text-xs text-muted-foreground"
              data-testid="attachment-empty"
            >
              暂无附件
            </div>
          )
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
              const isRenaming = renamingId === a.id;
              return (
                <div
                  key={a.id}
                  className="group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary/40"
                  data-testid="attachment-item"
                  onDoubleClick={() => !isRenaming && handleOpen(a)}
                  title={isRenaming ? undefined : "双击打开"}
                >
                  <AttachmentThumbnail
                    isImage={isImage}
                    thumbSrc={thumbSrc}
                    fileName={a.file_name}
                    onClick={isRenaming ? undefined : openLightbox}
                  />
                  <div className="flex-1 min-w-0">
                    {isRenaming ? (
                      // v1.8.0 inline 重命名输入框：Enter 提交 / Esc 取消
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void submitRename();
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            cancelRename();
                          }
                        }}
                        // 自动聚焦 + 选中文本便于直接覆盖输入
                        autoFocus
                        onFocus={(e) => e.target.select()}
                        className="w-full rounded border border-primary bg-background px-1.5 py-0.5 text-xs font-medium outline-none focus:ring-1 focus:ring-primary"
                        data-testid="attachment-rename-input"
                      />
                    ) : (
                      <div className="truncate text-xs font-medium">{a.file_name}</div>
                    )}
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
                  {/* 操作区：打开所在位置（始终显示）+ 编辑操作（只读时隐藏） */}
                  <div className="flex items-center">
                    {/* 「打开所在位置」— 图片/非图片通用，readonly 下也显示 */}
                    {!isRenaming && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 opacity-0 group-hover:opacity-100"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleOpenLocation(a);
                        }}
                        disabled={openLocationMutation.isPending}
                        data-testid="attachment-open-location"
                        title="打开所在位置"
                      >
                        <FolderOpen className="h-3 w-3" />
                      </Button>
                    )}
                    {!readonly &&
                      (isRenaming ? (
                        // 编辑模式：确认 + 取消
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={(e) => {
                              e.stopPropagation();
                              void submitRename();
                            }}
                            disabled={renameMutation.isPending || !renameValue.trim()}
                            data-testid="attachment-rename-confirm"
                            title="确认（Enter）"
                          >
                            <Check className="h-3 w-3 text-primary" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={(e) => {
                              e.stopPropagation();
                              cancelRename();
                            }}
                            data-testid="attachment-rename-cancel"
                            title="取消（Esc）"
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 opacity-0 group-hover:opacity-100"
                            onClick={(e) => {
                              e.stopPropagation();
                              startRename(a.id, a.file_name);
                            }}
                            data-testid="attachment-rename"
                            title="重命名"
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 opacity-0 group-hover:opacity-100"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDelete(a);
                            }}
                            disabled={deleteMutation.isPending}
                            data-testid="attachment-delete"
                            title="删除"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </>
                      ))}
                  </div>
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
          className={`fixed inset-0 z-[60] flex items-center justify-center ${lightboxOverlay}`}
          onClick={() => setLightboxPath(null)}
          data-testid="attachment-lightbox"
        >
          {/* 点击背景关闭；点击图片本身不关闭 */}
          <button
            type="button"
            className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-card/80 text-foreground hover:bg-card"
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
