/**
 * 项目类型 / 阶段 字典管理对话框（v2.3.0）
 *
 * 在「新建/编辑项目」对话框内通过"管理"按钮触发，提供：
 * - 创建新的项目类型 / 阶段（value + label）
 * - 重命名现有项目类型 / 阶段
 * - 删除项目类型 / 阶段
 * - 重置为默认
 *
 * 设计：
 * - 复用 Radix Dialog
 * - 内嵌一个紧凑的 inline 列表：每行 = 已有项 + 编辑 / 删除按钮
 * - 底部一个 input + 「添加」按钮
 * - 校验失败时禁用提交
 */
import { useState } from "react";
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
import { Pencil, Trash2, Check, X, RotateCcw, Plus } from "lucide-react";
import {
  useTaxonomyStore,
  useProjectTypeOptions,
  useProjectPhaseOptions,
  isValidLabel,
  isValidValue,
  normalizeValue,
} from "@/stores/taxonomy";
import { useConfirm } from "@/components/ui/ConfirmDialog";

interface Props {
  /** 必传：管理项目类型还是项目阶段 */
  kind: "type" | "phase";
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function TaxonomyManageDialog({ kind, open, onOpenChange }: Props) {
  const isType = kind === "type";
  const title = isType ? "管理项目类型" : "管理项目阶段";
  const desc = isType
    ? "项目类型用于在卡片 / 列表 / 详情中显示项目分类"
    : "项目阶段用于标识项目执行进度的当前节点";

  const types = useProjectTypeOptions();
  const phases = useProjectPhaseOptions();
  const items = isType ? types : phases;

  const createItem = useTaxonomyStore((s) =>
    isType ? s.createProjectType : s.createProjectPhase
  );
  const updateItem = useTaxonomyStore((s) =>
    isType ? s.updateProjectType : s.updateProjectPhase
  );
  const deleteItem = useTaxonomyStore((s) =>
    isType ? s.deleteProjectType : s.deleteProjectPhase
  );
  const reset = useTaxonomyStore((s) =>
    isType ? s.resetProjectTypes : s.resetProjectPhases
  );

  const confirm = useConfirm();
  const [editing, setEditing] = useState<{ value: string; label: string } | null>(null);
  const [newValue, setNewValue] = useState("");
  const [newLabel, setNewLabel] = useState("");

  const trimmedValue = normalizeValue(newValue);
  const trimmedLabel = newLabel.trim();
  const canAdd = isValidValue(trimmedValue) && isValidLabel(trimmedLabel);
  const valueExists = items.some((it) => it.value === trimmedValue);

  const resetForm = () => {
    setEditing(null);
    setNewValue("");
    setNewLabel("");
  };

  const handleAdd = () => {
    if (!canAdd) return;
    if (valueExists) return;
    createItem(trimmedValue, trimmedLabel);
    setNewValue("");
    setNewLabel("");
  };

  const startEdit = (value: string, label: string) => {
    setEditing({ value, label });
  };

  const commitEdit = () => {
    if (!editing) return;
    if (!isValidLabel(editing.label)) return;
    updateItem(editing.value, editing.label);
    setEditing(null);
  };

  const handleDelete = async (value: string, label: string) => {
    const ok = await confirm({
      title: isType ? "删除项目类型" : "删除项目阶段",
      description: `确定删除「${label}」？\n\n使用此类型的项目仍会保留原 value，但下拉选项中将不再显示。`,
      variant: "danger",
      confirmText: "确认删除",
    });
    if (!ok) return;
    deleteItem(value);
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: "重置为默认",
      description: `将恢复${isType ? "项目类型" : "项目阶段"}为内置默认值，自定义项将被清空。\n\n此操作不可撤销。`,
      variant: "danger",
      confirmText: "确认重置",
    });
    if (!ok) return;
    reset();
    resetForm();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) resetForm();
        onOpenChange(v);
      }}
    >
      <DialogContent
        className="max-w-md"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        data-testid={`taxonomy-manage-${kind}`}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{desc}</DialogDescription>
        </DialogHeader>

        {/* 现有项列表 */}
        <div className="space-y-1.5" data-testid={`taxonomy-list-${kind}`}>
          {items.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-4 text-center text-xs text-muted-foreground">
              暂无项，请在下方添加
            </div>
          ) : (
            items.map((it) => {
              const isEditing = editing?.value === it.value;
              return (
                <div
                  key={it.value}
                  className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5"
                  data-testid={`taxonomy-item-${kind}-${it.value}`}
                >
                  {isEditing ? (
                    <>
                      <Input
                        value={editing!.value}
                        disabled
                        className="h-7 w-24 text-[11px] font-mono opacity-60"
                      />
                      <Input
                        value={editing!.label}
                        onChange={(e) =>
                          setEditing({ ...editing!, label: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitEdit();
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setEditing(null);
                          }
                        }}
                        autoFocus
                        onFocus={(e) => e.target.select()}
                        className="h-7 flex-1 text-xs"
                        data-testid={`taxonomy-edit-input-${it.value}`}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={commitEdit}
                        disabled={!isValidLabel(editing!.label)}
                        data-testid={`taxonomy-edit-confirm-${it.value}`}
                        title="保存（Enter）"
                      >
                        <Check className="h-3 w-3 text-emerald-600" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={() => setEditing(null)}
                        data-testid={`taxonomy-edit-cancel-${it.value}`}
                        title="取消（Esc）"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {it.value}
                      </span>
                      <span className="flex-1 truncate text-xs font-medium">
                        {it.label}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={() => startEdit(it.value, it.label)}
                        data-testid={`taxonomy-edit-${it.value}`}
                        title="重命名"
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-destructive/70 hover:text-destructive"
                        onClick={() => void handleDelete(it.value, it.label)}
                        data-testid={`taxonomy-delete-${it.value}`}
                        title="删除"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* 新增项 */}
        <div className="mt-3 space-y-1.5 rounded-md border border-dashed border-border p-2">
          <div className="text-[10px] font-medium text-muted-foreground">添加新项</div>
          <div className="flex items-center gap-1.5">
            <Input
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder="标识（英文/数字）"
              className="h-7 w-32 font-mono text-[11px]"
              data-testid={`taxonomy-new-value-${kind}`}
            />
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder="显示名"
              className="h-7 flex-1 text-xs"
              data-testid={`taxonomy-new-label-${kind}`}
            />
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={handleAdd}
              disabled={!canAdd || valueExists}
              data-testid={`taxonomy-add-${kind}`}
              title={valueExists ? "标识已存在" : "添加"}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
          {valueExists && canAdd && (
            <div className="text-[10px] text-destructive">标识「{trimmedValue}」已存在</div>
          )}
          {!isValidValue(trimmedValue) && newValue.length > 0 && (
            <div className="text-[10px] text-destructive">
              标识需为 1-32 位字母/数字/下划线/连字符/中文
            </div>
          )}
          {!isValidLabel(trimmedLabel) && newLabel.length > 0 && (
            <div className="text-[10px] text-destructive">显示名不能为空且不超过 32 字</div>
          )}
        </div>

        <DialogFooter className="flex-row justify-between gap-2 sm:justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleReset()}
            data-testid={`taxonomy-reset-${kind}`}
            title="恢复为默认"
          >
            <RotateCcw className="mr-1 h-3 w-3" />
            恢复默认
          </Button>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
