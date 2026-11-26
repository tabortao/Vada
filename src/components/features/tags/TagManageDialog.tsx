/**
 * 标签管理对话框（v2.6.23 T-1076）
 *
 * - 新建：open + onOpenChange + defaultParentId
 * - 编辑：open + onOpenChange + initialTag
 * 字段：emoji + 名称 + 颜色 + 上级标签（仅一级可改）
 */

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Smile } from "lucide-react";
import { EmojiPicker } from "./EmojiPicker";
import { ColorPalettePicker } from "./ColorPalettePicker";
import { useCreateTag, useUpdateTag, useTagTree } from "@/hooks/useTags";
import { tagNameError } from "@/lib/tags";
import { errorMessage } from "@/lib/errors";
import type { Tag } from "@/types/tag";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** 编辑模式时传入 */
  initialTag?: Tag | null;
  /** 新建二级标签时预填 parent_id */
  defaultParentId?: string | null;
  /** 保存成功回调 */
  onSaved?: (tag: Tag) => void;
}

const DEFAULT_COLOR = "#A7D8F0";

export function TagManageDialog({
  open,
  onOpenChange,
  initialTag,
  defaultParentId,
  onSaved,
}: Props) {
  const isEditing = !!initialTag;
  const { data: tree = [] } = useTagTree();

  // 一级标签列表（仅在新建一级或编辑时可选 parent）
  const rootTags = tree.map((t) => ({ id: t.id, name: t.name, icon: t.icon, color: t.color }));

  const [icon, setIcon] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [parentId, setParentId] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = useCreateTag();
  const update = useUpdateTag();

  // 打开时初始化
  useEffect(() => {
    if (!open) return;
    if (initialTag) {
      setIcon(initialTag.icon ?? null);
      setName(initialTag.name);
      setColor(initialTag.color);
      setParentId(initialTag.parent_id ?? null);
    } else {
      setIcon(null);
      setName("");
      setColor(DEFAULT_COLOR);
      setParentId(defaultParentId ?? null);
    }
    setError(null);
  }, [open, initialTag, defaultParentId]);

  const handleSave = async () => {
    const err = tagNameError(name);
    if (err) {
      setError(err);
      return;
    }
    try {
      if (isEditing && initialTag) {
        const res = await update.mutateAsync({
          id: initialTag.id,
          input: {
            name: name.trim(),
            color,
            icon: icon ?? null,
            parent_id: parentId,
          },
        });
        onSaved?.(res);
      } else {
        const res = await create.mutateAsync({
          name: name.trim(),
          color,
          scope: "task",
          icon: icon ?? null,
          parent_id: parentId,
        });
        onSaved?.(res);
      }
      onOpenChange(false);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  // 二级标签：parent 锁定
  const parentLocked = isEditing && initialTag?.parent_id != null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="tag-manage-dialog">
        <DialogHeader>
          <DialogTitle>{isEditing ? "编辑标签" : "新建标签"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          {/* emoji + name 一行 */}
          <div className="flex items-end gap-2">
            <div className="relative">
              <Label className="text-xs">图标</Label>
              <button
                type="button"
                onClick={() => setEmojiOpen((v) => !v)}
                className="mt-1 flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-lg hover:bg-secondary"
                data-testid="tag-emoji-button"
              >
                {icon ?? <Smile className="h-4 w-4 text-muted-foreground" />}
              </button>
              {emojiOpen && (
                <EmojiPicker
                  value={icon}
                  onChange={(e) => {
                    setIcon(e);
                    setEmojiOpen(false);
                  }}
                  onClose={() => setEmojiOpen(false)}
                />
              )}
            </div>

            <div className="flex-1">
              <Label htmlFor="tag-name" className="text-xs">
                名称
              </Label>
              <Input
                id="tag-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="如：编程 / Work"
                className="mt-1"
                data-testid="tag-name-input"
              />
            </div>
          </div>

          {/* 错误提示 */}
          {error && (
            <p className="text-xs text-destructive" data-testid="tag-name-error">
              {error}
            </p>
          )}

          {/* 颜色 */}
          <div>
            <Label className="text-xs">颜色</Label>
            <div className="mt-1">
              <ColorPalettePicker value={color} onChange={setColor} />
            </div>
          </div>

          {/* 上级标签（仅新建一级时可选；二级 / 编辑二级时锁定） */}
          {!parentLocked && !initialTag?.parent_id && (
            <div>
              <Label className="text-xs">上级标签（不选则为一级）</Label>
              <Select
                value={parentId ?? "_none"}
                onValueChange={(v) => setParentId(v === "_none" ? null : v)}
              >
                <SelectTrigger className="mt-1 h-9" data-testid="tag-parent-select">
                  <SelectValue placeholder="无（一级标签）" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">— 无（一级标签）—</SelectItem>
                  {rootTags
                    .filter((t) => t.id !== initialTag?.id) // 不能选自己
                    .map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.icon ? `${t.icon} ` : ""}
                        {t.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {parentLocked && (
            <p className="text-xs text-muted-foreground">
              二级标签不可更改上级
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            onClick={handleSave}
            disabled={!name.trim() || create.isPending || update.isPending}
            data-testid="tag-save-btn"
          >
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
