import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Settings, X } from "lucide-react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { Project, ProjectInput } from "@/types/project";
import { PROJECT_COLOR_PALETTE, resolveProjectColor } from "@/lib/projectColors";
import { cn } from "@/lib/cn";
import { useUploadAttachment } from "@/hooks/useAttachments";
import {
  useProjectTypeOptions,
  useProjectPhaseOptions,
  DEFAULT_PROJECT_TYPES,
  DEFAULT_PROJECT_PHASES,
} from "@/stores/taxonomy";
import { TaxonomyManageDialog } from "./TaxonomyManageDialog";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project: Project | null;
  onSubmit: (input: ProjectInput) => Promise<void>;
}

export function ProjectFormDialog({ open, onOpenChange, project, onSubmit }: Props) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  // v2.3.0：项目类型/阶段从 taxonomy store 读取（用户可在「管理」中增删改）
  const [type, setType] = useState<string>(Object.keys(DEFAULT_PROJECT_TYPES)[0] ?? "other");
  const [phase, setPhase] = useState<string>(Object.keys(DEFAULT_PROJECT_PHASES)[0] ?? "pre_consult");
  const [client, setClient] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [notes, setNotes] = useState("");
  const [color, setColor] = useState<string | null>(null);
  // v2.2.8：项目缩略图（已上传的 attachment_id 或本地待上传路径）
  const [thumbnailAttachmentId, setThumbnailAttachmentId] = useState<string | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);
  const uploadAttachment = useUploadAttachment();
  // v2.3.0：管理子对话框
  const [manageType, setManageType] = useState(false);
  const [managePhase, setManagePhase] = useState(false);

  // v2.3.0：从 store 实时读取最新字典
  const typeOptions = useProjectTypeOptions();
  const phaseOptions = useProjectPhaseOptions();

  useEffect(() => {
    if (project) {
      setName(project.name);
      setCode(project.code ?? "");
      setType(project.type);
      setPhase(project.phase);
      setClient(project.client ?? "");
      setStartDate(project.start_date ?? "");
      setEndDate(project.end_date ?? "");
      setNotes(project.notes ?? "");
      setColor(project.color ?? null);
      // 缩略图沿用 project.thumbnail_path 作为预览源
      setThumbnailPreview(project.thumbnail_path ?? null);
      setThumbnailAttachmentId(null);
    } else {
      setName("");
      setCode("");
      setType(Object.keys(DEFAULT_PROJECT_TYPES)[0] ?? "other");
      setPhase(Object.keys(DEFAULT_PROJECT_PHASES)[0] ?? "pre_consult");
      setClient("");
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate("");
      setNotes("");
      setColor(PROJECT_COLOR_PALETTE[0]);
      setThumbnailPreview(null);
      setThumbnailAttachmentId(null);
    }
  }, [project, open]);

  /** v2.2.8：选择项目缩略图（仅图片） */
  const handlePickThumbnail = async () => {
    const selected = await openDialog({
      multiple: false,
      directory: false,
      filters: [{ name: "图片", extensions: ["png", "jpg", "jpeg", "gif", "bmp", "webp"] }],
    });
    if (!selected || Array.isArray(selected)) return;
    setThumbnailPreview(selected);
    // 注意：此时仅记录路径；项目保存时由调用方负责先把图片上传到「资料」目录
    // 这里仅记录路径，由父组件在 onCreate 成功后发起上传
    setThumbnailAttachmentId(null);
  };

  const clearThumbnail = () => {
    setThumbnailPreview(null);
    setThumbnailAttachmentId(null);
  };

  const submit = async () => {
    if (!name.trim()) return;
    // 选择图片后，先上传到「资料」子目录（复用 attachments 机制）
    let finalThumbnailPath = thumbnailPreview;
    if (thumbnailPreview && !thumbnailAttachmentId) {
      try {
        // 父组件需提供 project id；新建场景下 id 尚未生成，由调用方处理后期上传
        // 编辑场景直接用 project.id
        if (project?.id) {
          const att = await uploadAttachment.mutateAsync({
            project_id: project.id,
            task_id: null,
            source_path: thumbnailPreview,
            category: "reference",
          });
          finalThumbnailPath = att.absolute_path;
        }
        // 新建场景：finalThumbnailPath 保持为本地路径占位，由父组件创建项目后再上传
      } catch (e) {
        // 缩略图上传失败不阻塞主流程
        // eslint-disable-next-line no-console
        console.error("缩略图上传失败:", e);
      }
    }
    await onSubmit({
      name: name.trim(),
      code: code || null,
      type,
      phase,
      client: client || null,
      start_date: startDate || null,
      end_date: endDate || null,
      notes: notes || null,
      color: color || null,
      thumbnail_path: finalThumbnailPath ?? null,
    });
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        {/* v2.2.8：阻止外部点击/ESC 关闭；只能手动点 ✕ 或 取消/保存 */}
        <DialogContent
          className="max-w-xl"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{project ? "编辑项目" : "新建项目"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div>
              <Label className="mb-1.5 block">项目名 *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                {/* v2.2.8：「项目代号」→「项目编号」 */}
                <Label className="mb-1.5 block">项目编号</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="可选" />
              </div>
              <div>
                <Label className="mb-1.5 block">客户</Label>
                <Input value={client} onChange={(e) => setClient(e.target.value)} placeholder="可选" />
              </div>
            </div>

            {/* v2.3.0：项目类型 / 阶段由 store 驱动 + 「管理」按钮（齿轮图标）*/}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label>项目类型</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground"
                    onClick={() => setManageType(true)}
                    title="管理项目类型"
                    data-testid="manage-project-types"
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <Select value={type} onValueChange={setType}>
                  <SelectTrigger data-testid="project-type-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {typeOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label>项目阶段</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground"
                    onClick={() => setManagePhase(true)}
                    title="管理项目阶段"
                    data-testid="manage-project-phases"
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <Select value={phase} onValueChange={setPhase}>
                  <SelectTrigger data-testid="project-phase-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {phaseOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">起始日期</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div>
                <Label className="mb-1.5 block">截止日期</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>

            <div>
              <Label className="mb-1.5 block">项目颜色（用于日历区分）</Label>
              <div className="flex flex-wrap items-center gap-2" data-testid="project-color-picker">
                {PROJECT_COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    title={c}
                    aria-label={`选择颜色 ${c}`}
                    data-testid={`project-color-swatch-${c.replace("#", "")}`}
                    className={cn(
                      "h-7 w-7 rounded-full border-2 transition-all hover:scale-110",
                      resolveProjectColor(color) === c
                        ? "border-foreground ring-2 ring-primary ring-offset-1"
                        : "border-transparent"
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
                {/* 自定义颜色输入 */}
                <input
                  type="color"
                  value={resolveProjectColor(color)}
                  onChange={(e) => setColor(e.target.value)}
                  title="自定义颜色"
                  aria-label="自定义颜色"
                  data-testid="project-color-custom"
                  className="h-7 w-7 cursor-pointer rounded-full border-2 border-border bg-transparent p-0"
                />
                {/* 清除颜色 */}
                <button
                  type="button"
                  onClick={() => setColor(null)}
                  title="不设置颜色"
                  aria-label="不设置颜色"
                  data-testid="project-color-clear"
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] text-muted-foreground hover:scale-110",
                    color === null ? "border-foreground" : "border-border"
                  )}
                >
                  ×
                </button>
              </div>
            </div>

            {/* v2.2.8：项目缩略图 */}
            <div>
              <Label className="mb-1.5 block">项目缩略图</Label>
              <div className="flex items-center gap-3">
                <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/30">
                  {thumbnailPreview ? (
                    <img
                      src={
                        thumbnailPreview.startsWith("asset:") ||
                        thumbnailPreview.startsWith("http")
                          ? thumbnailPreview
                          : convertFileSrc(thumbnailPreview)
                      }
                      alt="缩略图预览"
                      className="h-full w-full object-cover"
                      data-testid="project-thumbnail-preview"
                    />
                  ) : (
                    <span className="text-[10px] text-muted-foreground">未设置</span>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Button type="button" variant="outline" size="sm" onClick={handlePickThumbnail}>
                    选择图片
                  </Button>
                  {thumbnailPreview && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={clearThumbnail}
                      className="h-7 px-2 text-muted-foreground"
                    >
                      <X className="mr-1 h-3 w-3" />
                      清除
                    </Button>
                  )}
                  <span className="text-[10px] text-muted-foreground">
                    200×200 建议，支持 png/jpg/webp
                  </span>
                </div>
              </div>
            </div>

            <div>
              <Label className="mb-1.5 block">备注</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="（可选）"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button onClick={submit} disabled={!name.trim()}>
              {project ? "保存" : "创建"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* v2.3.0：管理子对话框（嵌套在 ProjectFormDialog 内） */}
      <TaxonomyManageDialog
        kind="type"
        open={manageType}
        onOpenChange={setManageType}
      />
      <TaxonomyManageDialog
        kind="phase"
        open={managePhase}
        onOpenChange={setManagePhase}
      />
    </>
  );
}
