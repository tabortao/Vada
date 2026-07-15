/**
 * StatusManageDialog 任务状态管理对话框（T-1071，v2.6.20）
 *
 * 在「设置 → 任务与列表」一节触发，提供：
 * - 列出所有 task_statuses 字典项
 * - 新建状态：value（小写英文/数字/下划线）+ label + icon（emoji 或 lucide:xxx）+ color + kind
 * - 编辑：label / icon / color / kind（系统项不可改 kind）
 * - 删除：is_system=1 不可删；有任务引用则报错
 * - 颜色：可点击弹出 ColorPicker（项目色板 + 自定义 RGB/HEX）
 * - 颜色 / 图标实时预览在输入框右侧
 *
 * 复用：
 * - Radix Dialog（与 TaxonomyManageDialog 一致）
 * - useConfirm 弹删除确认
 * - useTaskStatuses 系列 hooks 调 IPC
 */
import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Pencil,
  Trash2,
  Check,
  X,
  Plus,
  Circle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  useTaskStatuses,
  useCreateTaskStatus,
  useUpdateTaskStatus,
  useDeleteTaskStatus,
} from "@/hooks/useTaskStatuses";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { ColorPicker } from "@/components/features/projects/ColorPicker";
import type { TaskStatus, TaskStatusKind } from "@/types/taskStatus";
import { cn } from "@/lib/cn";
import { resolveStatusDisplay, type StatusDisplay } from "@/lib/statusDisplay";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

/** kind 选项（系统状态 kind 不可改） */
const KIND_OPTIONS: { value: TaskStatusKind; label: string }[] = [
  { value: "active", label: "进行中类" },
  { value: "completed", label: "已完成类" },
  { value: "cancelled", label: "已取消类" },
];

/** value 校验：小写字母开头 + 小写字母/数字/下划线，1-32 */
function isValidValue(v: string): boolean {
  if (!v) return false;
  if (v.length > 32) return false;
  return /^[a-z][a-z0-9_]*$/.test(v);
}

function isValidLabel(v: string): boolean {
  const t = v.trim();
  return t.length > 0 && t.length <= 32;
}

function isValidColor(v: string): boolean {
  const c = v.trim();
  if (!c) return false;
  return (
    (c.startsWith("#") && (c.length === 4 || c.length === 7)) ||
    c.startsWith("rgb(") ||
    c.startsWith("rgba(") ||
    c.startsWith("hsl(") ||
    c.startsWith("hsla(")
  );
}

export function StatusManageDialog({ open, onOpenChange }: Props) {
  const { data: statuses = [] } = useTaskStatuses();
  const createMut = useCreateTaskStatus();
  const updateMut = useUpdateTaskStatus();
  const deleteMut = useDeleteTaskStatus();
  const confirm = useConfirm();

  const [editing, setEditing] = useState<string | null>(null);
  // 新建草稿
  const [draft, setDraft] = useState({
    value: "",
    label: "",
    icon: "",
    color: "#5B5BD6",
    kind: "active" as TaskStatusKind,
  });
  // 颜色选择器展开项（edit / new）
  const [pickerOpenFor, setPickerOpenFor] = useState<"new" | string | null>(null);
  // kind 菜单展开
  const [kindMenuOpen, setKindMenuOpen] = useState(false);

  const sortedStatuses = useMemo(
    () => statuses.slice().sort((a, b) => a.sort_order - b.sort_order),
    [statuses],
  );

  const reset = () => {
    setEditing(null);
    setDraft({ value: "", label: "", icon: "", color: "#5B5BD6", kind: "active" });
    setPickerOpenFor(null);
    setKindMenuOpen(false);
  };

  const handleAdd = async () => {
    if (!isValidValue(draft.value) || !isValidLabel(draft.label) || !isValidColor(draft.color)) {
      return;
    }
    try {
      await createMut.mutateAsync({
        value: draft.value.trim(),
        label: draft.label.trim(),
        icon: draft.icon.trim() || null,
        color: draft.color.trim(),
        kind: draft.kind,
      });
      reset();
    } catch (err) {
      // eslint-disable-next-line no-alert
      alert(`新增失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleUpdate = async (s: TaskStatus, patch: Partial<{
    label: string;
    icon: string | null;
    color: string;
    kind: TaskStatusKind;
  }>) => {
    try {
      await updateMut.mutateAsync({
        id: s.id,
        input: {
          id: s.id,
          value: s.value,
          label: patch.label ?? s.label,
          icon: patch.icon === undefined ? s.icon : patch.icon,
          color: patch.color ?? s.color,
          kind: patch.kind ?? s.kind,
        },
      });
    } catch (err) {
      // eslint-disable-next-line no-alert
      alert(`更新失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDelete = async (s: TaskStatus) => {
    const ok = await confirm({
      title: "删除任务状态",
      description: `确定删除「${s.label}」？\n\n如果还有任务引用此状态，需先将任务迁移到其他状态。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    try {
      await deleteMut.mutateAsync(s.id);
    } catch (err) {
      // eslint-disable-next-line no-alert
      alert(`删除失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent
        className="max-w-2xl"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        data-testid="status-manage-dialog"
      >
        <DialogHeader>
          <DialogTitle>管理任务状态</DialogTitle>
          <DialogDescription>
            自定义任务的状态：名称、图标、颜色与类型（进行中类 / 已完成类 / 已取消类）。
            系统内置状态不可删除。
          </DialogDescription>
        </DialogHeader>

        {/* 现有项列表 */}
        <div className="max-h-[50vh] space-y-1.5 overflow-y-auto" data-testid="status-manage-list">
          {sortedStatuses.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-4 text-center text-xs text-muted-foreground">
              加载中…
            </div>
          ) : (
            sortedStatuses.map((s) => (
              <StatusRow
                key={s.id}
                status={s}
                isEditing={editing === s.id}
                pickerOpen={pickerOpenFor === s.id}
                onToggleEdit={() => setEditing(editing === s.id ? null : s.id)}
                onUpdate={(patch) => void handleUpdate(s, patch)}
                onDelete={() => void handleDelete(s)}
                onOpenPicker={(open) => setPickerOpenFor(open ? s.id : null)}
                kindMenuOpen={false}
                setKindMenuOpen={() => { /* no-op, only used in new row */ }}
              />
            ))
          )}
        </div>

        {/* 新增项 */}
        <div className="mt-3 space-y-1.5 rounded-md border border-dashed border-border p-2">
          <div className="text-[10px] font-medium text-muted-foreground">添加新状态</div>
          <div className="grid grid-cols-[120px_1fr_36px_36px] items-center gap-1.5">
            <Input
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleAdd();
              }}
              placeholder="标识（英文）"
              className="h-7 font-mono text-[11px]"
              data-testid="status-new-value"
            />
            <Input
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleAdd();
              }}
              placeholder="显示名（中文）"
              className="h-7 text-xs"
              data-testid="status-new-label"
            />
            {/* 图标输入（emoji 或 lucide:xxx） */}
            <Input
              value={draft.icon}
              onChange={(e) => setDraft({ ...draft, icon: e.target.value })}
              placeholder="图标"
              className="h-7 text-center text-xs"
              maxLength={4}
              data-testid="status-new-icon"
              title="emoji 或 lucide:xxx"
            />
            {/* 颜色块 + 选择器 */}
            <button
              type="button"
              onClick={() => setPickerOpenFor(pickerOpenFor === "new" ? null : "new")}
              className="h-7 w-7 rounded border border-border"
              style={{ background: draft.color }}
              data-testid="status-new-color-swatch"
              title="选择颜色"
            />
          </div>
          {/* 第二行：kind 选择 + 添加按钮 */}
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => setKindMenuOpen((v) => !v)}
                className="flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] hover:bg-secondary"
                data-testid="status-new-kind-trigger"
              >
                {KIND_OPTIONS.find((k) => k.value === draft.kind)?.label}
                {kindMenuOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
              {kindMenuOpen && (
                <div className="absolute left-0 top-8 z-10 w-32 rounded-md border border-border bg-card p-1 shadow-md">
                  {KIND_OPTIONS.map((k) => (
                    <button
                      key={k.value}
                      type="button"
                      onClick={() => {
                        setDraft({ ...draft, kind: k.value });
                        setKindMenuOpen(false);
                      }}
                      className={cn(
                        "block w-full rounded-sm px-2 py-1 text-left text-[11px] hover:bg-secondary",
                        draft.kind === k.value && "bg-secondary font-medium",
                      )}
                      data-testid={`status-new-kind-${k.value}`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-1 items-center gap-1.5 text-[10px] text-muted-foreground">
              {draft.icon && <span className="text-sm">{draft.icon}</span>}
              <span
                className="h-3 w-3 rounded-full border border-border"
                style={{ background: draft.color }}
              />
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => void handleAdd()}
              disabled={
                !isValidValue(draft.value) ||
                !isValidLabel(draft.label) ||
                !isValidColor(draft.color)
              }
              data-testid="status-new-add"
              title="添加"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
          {draft.value.length > 0 && !isValidValue(draft.value) && (
            <div className="text-[10px] text-destructive">
              标识需为 1-32 位小写字母/数字/下划线，且以字母开头
            </div>
          )}
          {draft.label.length > 0 && !isValidLabel(draft.label) && (
            <div className="text-[10px] text-destructive">显示名不能为空且不超过 32 字</div>
          )}
          {/* 新建用的 ColorPicker */}
          {pickerOpenFor === "new" && (
            <div className="mt-1">
              <ColorPicker
                value={draft.color}
                onChange={(c) => setDraft({ ...draft, color: c })}
                onClose={() => setPickerOpenFor(null)}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface StatusRowProps {
  status: TaskStatus;
  isEditing: boolean;
  pickerOpen: boolean;
  onToggleEdit: () => void;
  onUpdate: (patch: Partial<{
    label: string;
    icon: string | null;
    color: string;
    kind: TaskStatusKind;
  }>) => void;
  onDelete: () => void;
  onOpenPicker: (open: boolean) => void;
  kindMenuOpen: boolean;
  setKindMenuOpen: (v: boolean) => void;
}

function StatusRow({
  status,
  isEditing,
  pickerOpen,
  onToggleEdit,
  onUpdate,
  onDelete,
  onOpenPicker,
  kindMenuOpen,
  setKindMenuOpen,
}: StatusRowProps) {
  const [labelDraft, setLabelDraft] = useState(status.label);
  const [iconDraft, setIconDraft] = useState(status.icon ?? "");
  const [colorDraft, setColorDraft] = useState(status.color);
  const [kindDraft, setKindDraft] = useState<TaskStatusKind>(status.kind);

  // 同步外部 status 变化
  useMemo(() => {
    setLabelDraft(status.label);
    setIconDraft(status.icon ?? "");
    setColorDraft(status.color);
    setKindDraft(status.kind);
  }, [status]);

  // 把数据库 icon 解析成 emoji / lucide 命名空间
  const disp = resolveStatusDisplay(status.value, new Map([[status.value, status]]), status.value);

  const commit = () => {
    onUpdate({
      label: labelDraft.trim(),
      icon: iconDraft.trim() || null,
      color: colorDraft.trim(),
      kind: kindDraft,
    });
    onToggleEdit();
  };

  return (
    <div
      className={cn(
        "rounded-md border border-border bg-muted/30 px-2 py-1.5",
        isEditing && "border-primary/40 bg-primary/5",
      )}
      data-testid={`status-item-${status.value}`}
    >
      {isEditing ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-[120px_1fr_36px_36px] items-center gap-1.5">
            <Input
              value={status.value}
              disabled
              className="h-7 w-full font-mono text-[11px] opacity-60"
              title="value 不可修改"
            />
            <Input
              value={labelDraft}
              onChange={(e) => setLabelDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
                else if (e.key === "Escape") onToggleEdit();
              }}
              autoFocus
              className="h-7 text-xs"
              data-testid={`status-edit-label-${status.value}`}
            />
            <Input
              value={iconDraft}
              onChange={(e) => setIconDraft(e.target.value)}
              className="h-7 text-center text-xs"
              maxLength={4}
              data-testid={`status-edit-icon-${status.value}`}
              title="emoji 或 lucide:xxx"
            />
            <button
              type="button"
              onClick={() => onOpenPicker(!pickerOpen)}
              className="h-7 w-7 rounded border border-border"
              style={{ background: colorDraft }}
              data-testid={`status-edit-color-swatch-${status.value}`}
              title="选择颜色"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {/* kind 选择（系统项禁用） */}
            <div className="relative">
              <button
                type="button"
                onClick={() => !status.is_system && setKindMenuOpen(!kindMenuOpen)}
                disabled={status.is_system}
                className={cn(
                  "flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px]",
                  !status.is_system && "hover:bg-secondary",
                  status.is_system && "cursor-not-allowed opacity-60",
                )}
                data-testid={`status-edit-kind-trigger-${status.value}`}
                title={status.is_system ? "系统项 kind 不可改" : "修改类型"}
              >
                {KIND_OPTIONS.find((k) => k.value === kindDraft)?.label}
                {!status.is_system && (kindMenuOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
              </button>
              {kindMenuOpen && !status.is_system && (
                <div className="absolute left-0 top-8 z-10 w-32 rounded-md border border-border bg-card p-1 shadow-md">
                  {KIND_OPTIONS.map((k) => (
                    <button
                      key={k.value}
                      type="button"
                      onClick={() => {
                        setKindDraft(k.value);
                        setKindMenuOpen(false);
                      }}
                      className={cn(
                        "block w-full rounded-sm px-2 py-1 text-left text-[11px] hover:bg-secondary",
                        kindDraft === k.value && "bg-secondary font-medium",
                      )}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-1 items-center justify-end gap-1">
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                onClick={commit}
                disabled={!isValidLabel(labelDraft) || !isValidColor(colorDraft)}
                data-testid={`status-edit-confirm-${status.value}`}
                title="保存（Enter）"
              >
                <Check className="h-3 w-3 text-emerald-600" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                onClick={onToggleEdit}
                data-testid={`status-edit-cancel-${status.value}`}
                title="取消（Esc）"
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          </div>
          {pickerOpen && (
            <div className="mt-1">
              <ColorPicker
                value={colorDraft}
                onChange={(c) => setColorDraft(c)}
                onClose={() => onOpenPicker(false)}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {status.value}
          </span>
          {/* 预览图标（emoji 直接渲染，lucide 命名空间 fallback 为 Circle） */}
          {disp.emoji ? (
            <span className="text-base leading-none">{disp.emoji}</span>
          ) : (
            <disp.Icon className="h-3.5 w-3.5" style={{ color: status.color }} />
          )}
          <span className="flex-1 truncate text-xs font-medium">{status.label}</span>
          <span
            className="h-3 w-3 rounded-full border border-border"
            style={{ background: status.color }}
            title={status.color}
            data-testid={`status-color-dot-${status.value}`}
          />
          <span className="rounded bg-background/60 px-1 py-0.5 text-[9px] text-muted-foreground">
            {KIND_OPTIONS.find((k) => k.value === status.kind)?.label ?? status.kind}
          </span>
          {status.is_system && (
            <span
              className="rounded bg-primary/15 px-1 py-0.5 text-[9px] text-primary"
              title="系统内置，不可删除"
            >
              系统
            </span>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={onToggleEdit}
            data-testid={`status-edit-${status.value}`}
            title="编辑"
          >
            <Pencil className="h-3 w-3" />
          </Button>
          {!status.is_system && (
            <Button
              size="icon"
              variant="ghost"
              className="h-6 w-6 text-destructive/70 hover:text-destructive"
              onClick={onDelete}
              data-testid={`status-delete-${status.value}`}
              title="删除"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// 避免 Circle 未使用的 lint 警告（fallback 元素类型用）
void Circle;
