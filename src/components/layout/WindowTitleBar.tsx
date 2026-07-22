/**
 * WindowTitleBar — Vada 自绘窗口标题栏（T-3014 / v2.11.7）
 *
 * 设计要点：
 * - 高度 36px；左侧为可拖拽区（data-tauri-drag-region），右侧为窗口控制按钮
 * - 三个控制按钮：最小化 / 最大化（切换） / 关闭
 * - 关闭按钮调用 `appWindow.close()`，由 Rust 端 `plugins::system_tray` 拦截
 *   `CloseRequested` 事件，按用户设置 `close_action` 决定隐藏到托盘 / 真正退出
 * - `isMaximized` 状态通过 `appWindow.onResized` 实时同步，按钮图标自动切换
 *
 * 主题：
 * - 颜色全部走 CSS 变量（`--card` / `--border` / `--muted-foreground`）
 * - 亮 / 暗主题自动适配
 *
 * 参考实现：[`docs/Reference/tauri-app-template/src/components/title-bar.tsx`](file:///d:/Code/Rust/Vada/docs/Reference/tauri-app-template/src/components/title-bar.tsx)
 */

import { useEffect, useState, type ReactNode } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { Minus, Maximize2, Minimize2, X } from "lucide-react";

interface WindowTitleBarProps {
  /** 标题文本（可省略，仅显示 Vada Logo） */
  title?: string;
  /** 拖拽区右侧的自定义工具区（如搜索、设置入口） */
  rightSlot?: ReactNode;
}

export function WindowTitleBar({ title, rightSlot }: WindowTitleBarProps) {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const appWindow = getCurrentWebviewWindow();

    // 初始化最大化状态
    appWindow.isMaximized().then(setIsMaximized).catch(() => {
      // ignore：开发模式下非 Tauri 上下文会失败
    });

    // 监听窗口尺寸变化
    const unlisten = appWindow.onResized(async () => {
      try {
        const maximized = await appWindow.isMaximized();
        setIsMaximized(maximized);
      } catch {
        // ignore
      }
    });

    return () => {
      unlisten.then((fn) => fn()).catch(() => {
        // ignore
      });
    };
  }, []);

  const handleMinimize = async () => {
    try {
      await getCurrentWebviewWindow().minimize();
    } catch (e) {
      console.error("[WindowTitleBar] minimize failed:", e);
    }
  };

  const handleToggleMaximize = async () => {
    try {
      await getCurrentWebviewWindow().toggleMaximize();
    } catch (e) {
      console.error("[WindowTitleBar] toggleMaximize failed:", e);
    }
  };

  const handleClose = async () => {
    try {
      // 由 Rust 端 plugins::system_tray 拦截 CloseRequested：
      // - close_action == "tray" → hide() + prevent_close
      // - close_action == "exit" → 不拦截，应用退出
      await getCurrentWebviewWindow().close();
    } catch (e) {
      console.error("[WindowTitleBar] close failed:", e);
    }
  };

  return (
    <div
      data-testid="window-title-bar"
      className="flex h-9 flex-shrink-0 items-center justify-between border-b border-border bg-card text-card-foreground select-none"
    >
      {/* 左侧：拖拽区（logo + 标题） */}
      <div
        data-tauri-drag-region
        data-testid="window-title-bar-drag"
        className="flex h-full flex-1 items-center gap-2 pl-3"
      >
        <div
          aria-hidden="true"
          className="flex h-5 w-5 items-center justify-center rounded bg-primary text-[11px] font-bold text-primary-foreground"
        >
          V
        </div>
        {title && (
          <span className="text-[12px] font-medium text-muted-foreground">
            {title}
          </span>
        )}
      </div>

      {/* 中间：可选工具区（不参与拖拽） */}
      {rightSlot && (
        <div className="flex items-center gap-1 px-2">{rightSlot}</div>
      )}

      {/* 右侧：窗口控制按钮 */}
      <div className="flex h-full items-center">
        <button
          onClick={handleMinimize}
          data-testid="window-title-bar-minimize"
          aria-label="最小化"
          tabIndex={-1}
          className="flex h-full w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:bg-muted"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          onClick={handleToggleMaximize}
          data-testid="window-title-bar-maximize"
          aria-label={isMaximized ? "还原" : "最大化"}
          tabIndex={-1}
          className="flex h-full w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:bg-muted"
        >
          {isMaximized ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          onClick={handleClose}
          data-testid="window-title-bar-close"
          aria-label="关闭"
          tabIndex={-1}
          className="flex h-full w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground focus:outline-none focus-visible:bg-destructive"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
