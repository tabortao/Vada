/**
 * 个人资料设置卡片（v2.8.0）
 *
 * 功能：
 * - 上传头像：调 `avatar_upload` 命令，文件复制到 `${data_dir}/avatars/avatar.png`
 * - 清除头像：调 `avatar_clear` 命令，物理删除 + 清空 settings
 * - 实时预览：上传后立即用 `convertFileSrc` 读取
 *
 * 文件选择走 Tauri 的 `open` dialog（directory=false, filters=image），
 * 选中的本地路径直接传给后端命令（后端负责复制）。
 */
import { useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { convertFileSrc } from "@tauri-apps/api/core";
import { User, Upload, Trash2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useSettings, useUploadAvatar, useClearAvatar } from "@/hooks/useSettings";
import { toast } from "sonner";

const AVATAR_SIZE = 80; // 头像预览尺寸 80×80

/**
 * 渲染头像（v2.8.0）
 *
 * - 有路径：用 <img> 读取本地文件（走 asset protocol）
 * - 无路径：回退到默认 User 图标（保持原 PrimaryNav 视觉一致）
 */
export function AvatarPreview({ size = AVATAR_SIZE }: { size?: number }) {
  const { data: settings } = useSettings();
  const src = settings?.avatar_path ? convertFileSrc(settings.avatar_path) : null;
  return (
    <div
      className="flex items-center justify-center overflow-hidden rounded-full bg-primary/20 text-primary"
      style={{ width: size, height: size }}
      data-testid="avatar-preview"
    >
      {src ? (
        <img
          src={src}
          alt="头像"
          className="h-full w-full object-cover"
          data-testid="avatar-img"
        />
      ) : (
        <User
          className="text-primary"
          style={{ width: size * 0.5, height: size * 0.5 }}
        />
      )}
    </div>
  );
}

export function PersonalProfileSection() {
  const upload = useUploadAvatar();
  const clear = useClearAvatar();
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function pickAndUpload() {
    try {
      const picked = await openDialog({
        multiple: false,
        directory: false,
        filters: [
          {
            name: "图片",
            extensions: ["png", "jpg", "jpeg", "webp"],
          },
        ],
      });
      // 取消选择
      if (!picked || Array.isArray(picked)) return;
      setBusy(true);
      try {
        await upload.mutateAsync(picked);
        toast.success("头像已更新");
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        toast.error(`头像上传失败：${msg}`);
      } finally {
        setBusy(false);
      }
    } catch (e) {
      // dialog 自身失败（Tauri 不可用时）：尝试 <input type=file> 兜底
      fileInputRef.current?.click();
    }
  }

  async function handleClear() {
    setBusy(true);
    try {
      await clear.mutateAsync();
      toast.success("头像已清除");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(`清除失败：${msg}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <User className="h-4 w-4 text-primary" />
          个人资料
        </CardTitle>
        <CardDescription>设置你的头像（显示在左侧导航栏）</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4" data-testid="avatar-section">
          <AvatarPreview />
          <div className="flex flex-col gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={pickAndUpload}
              disabled={busy || upload.isPending}
              data-testid="avatar-upload-btn"
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              上传头像
            </Button>
            <AvatarClearButton onClear={handleClear} busy={busy || clear.isPending} />
            {/* 隐藏的 <input> 兜底：Tauri dialog 不可用时允许浏览器选文件 */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              data-testid="avatar-fallback-input"
            />
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">
          支持 PNG / JPG / WebP，最大 5MB。文件存放在 <code>data_dir/avatars/avatar.png</code>。
        </p>
      </CardContent>
    </Card>
  );
}

/** 清除按钮（仅在有头像时显示） */
function AvatarClearButton({
  onClear,
  busy,
}: {
  onClear: () => void;
  busy: boolean;
}) {
  const { data: settings } = useSettings();
  if (!settings?.avatar_path) return null;
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={onClear}
      disabled={busy}
      data-testid="avatar-clear-btn"
      className="text-muted-foreground hover:text-destructive"
    >
      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
      移除头像
    </Button>
  );
}
