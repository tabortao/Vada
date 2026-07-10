/**
 * ConfirmDialog 自定义确认对话框（v2.3.0）
 *
 * 设计目标：
 * - 替代 `window.confirm` / Tauri `ask` 默认丑陋的 OS 对话框
 * - 提供更精美的视觉样式（左侧图标 + 标题 + 描述 + 双按钮 + 危险变体红色高亮）
 * - 通过 `useConfirm()` hook 让任何组件能 `await confirm({...})` 触发全局确认
 * - 全局只渲染一个 `<ConfirmHost />` 实例（由 App.tsx 挂载），避免多 Dialog 冲突
 *
 * 用法：
 * ```tsx
 * // 1. App.tsx 内挂载全局 host
 * <ConfirmHost />
 *
 * // 2. 任何组件内
 * const confirm = useConfirm();
 * const ok = await confirm({
 *   title: "删除附件？",
 *   description: "附件将永久删除",
 *   variant: "danger",
 * });
 * if (ok) { ... }
 * ```
 */
import { create } from "zustand";
import { AlertTriangle, Info } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** 确认对话框配置 */
export interface ConfirmOptions {
  /** 标题（必填，简短有力） */
  title: string;
  /** 描述（可选，支持多行 `\n`） */
  description?: string;
  /** 变体：default=主色，danger=红色（删除/危险操作） */
  variant?: "default" | "danger";
  /** 确认按钮文案，默认"确定" */
  confirmText?: string;
  /** 取消按钮文案，默认"取消" */
  cancelText?: string;
}

interface ConfirmState {
  open: boolean;
  options: ConfirmOptions | null;
  /** 当前未 resolve 的 Promise 决议函数 */
  resolver: ((value: boolean) => void) | null;
  /**
   * 触发一个确认对话框，返回 Promise<boolean>
   * - 用户点确定 → resolve true
   * - 用户点取消/ESC/遮罩 → resolve false
   */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** 内部用：决议当前 Promise 并关闭对话框 */
  resolve: (value: boolean) => void;
}

/**
 * 全局 Confirm 对话框 store
 *
 * 不持久化（重启后状态丢失是预期行为）
 */
export const useConfirmStore = create<ConfirmState>((set, get) => ({
  open: false,
  options: null,
  resolver: null,
  confirm: (options) => {
    return new Promise<boolean>((resolve) => {
      // 如果已有未关闭的对话框，自动 resolve false（兜底避免悬挂）
      const prev = get().resolver;
      if (prev) prev(false);
      set({
        open: true,
        options,
        resolver: resolve,
      });
    });
  },
  resolve: (value) => {
    const { resolver } = get();
    if (resolver) resolver(value);
    set({ open: false, options: null, resolver: null });
  },
}));

/**
 * 在组件内获取 confirm 函数
 */
export function useConfirm() {
  return useConfirmStore((s) => s.confirm);
}

/**
 * 全局 ConfirmHost 组件
 *
 * 在 App 根节点挂载一次，内部监听 store 状态变化渲染 Radix Dialog
 */
export function ConfirmHost() {
  const open = useConfirmStore((s) => s.open);
  const options = useConfirmStore((s) => s.options);
  const resolve = useConfirmStore((s) => s.resolve);

  if (!options) return null;

  const variant = options.variant ?? "default";
  const confirmText = options.confirmText ?? "确定";
  const cancelText = options.cancelText ?? "取消";

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) resolve(false);
      }}
    >
      <DialogContent
        className="max-w-md"
        data-testid="confirm-dialog"
      >
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full",
                variant === "danger"
                  ? "bg-destructive/10 text-destructive"
                  : "bg-primary/10 text-primary"
              )}
            >
              {variant === "danger" ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <Info className="h-5 w-5" />
              )}
            </div>
            <div className="flex-1 space-y-1.5">
              <DialogTitle className="text-base" data-testid="confirm-dialog-title">
                {options.title}
              </DialogTitle>
              {options.description && (
                <DialogDescription
                  className="whitespace-pre-wrap text-sm text-muted-foreground"
                  data-testid="confirm-dialog-description"
                >
                  {options.description}
                </DialogDescription>
              )}
            </div>
          </div>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            onClick={() => resolve(false)}
            data-testid="confirm-dialog-cancel"
          >
            {cancelText}
          </Button>
          <Button
            variant={variant === "danger" ? "destructive" : "default"}
            onClick={() => resolve(true)}
            data-testid="confirm-dialog-confirm"
          >
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
