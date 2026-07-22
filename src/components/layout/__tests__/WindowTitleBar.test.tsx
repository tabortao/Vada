/**
 * WindowTitleBar 组件测试（T-3014 / v2.11.7 + T-3015 / v2.11.8）
 *
 * 覆盖：
 * - 渲染：拖拽区 + 三个按钮（T-3015 移除 Logo + 标题）
 * - 交互：点击最小化 / 最大化 / 关闭按钮 → 对应 Tauri API 被调用
 * - 状态：初始 isMaximized=false 时显示 Maximize2 图标
 * - props：rightSlot 正确渲染
 * - 拖拽区带有 data-tauri-drag-region 属性
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

// Tauri webviewWindow mock（必须在 import 组件之前）
const mockMinimize = vi.fn();
const mockToggleMaximize = vi.fn();
const mockClose = vi.fn();
const mockIsMaximized = vi.fn();
const mockOnResized = vi.fn();

vi.mock("@tauri-apps/api/webviewWindow", () => ({
  getCurrentWebviewWindow: () => ({
    minimize: mockMinimize,
    toggleMaximize: mockToggleMaximize,
    close: mockClose,
    isMaximized: mockIsMaximized,
    onResized: mockOnResized,
  }),
}));

import { WindowTitleBar } from "../WindowTitleBar";

describe("WindowTitleBar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // 默认窗口非最大化
    mockIsMaximized.mockResolvedValue(false);
    // onResized 返回一个 thenable，模拟 Tauri 的 unlisten 句柄
    mockOnResized.mockResolvedValue(() => {});
  });

  afterEach(() => {
    cleanup();
  });

  it("渲染：拖拽区 + 三个控制按钮（T-3015：不再渲染 Logo + 标题）", () => {
    render(<WindowTitleBar />);
    // 三个按钮（按 testid 查找）
    expect(screen.getByTestId("window-title-bar-minimize")).toBeInTheDocument();
    expect(screen.getByTestId("window-title-bar-maximize")).toBeInTheDocument();
    expect(screen.getByTestId("window-title-bar-close")).toBeInTheDocument();
    // 拖拽区存在
    expect(screen.getByTestId("window-title-bar-drag")).toBeInTheDocument();
  });

  it("T-3015：拖拽区为空占位，不再渲染 V Logo + 标题文字", () => {
    const { container } = render(<WindowTitleBar />);
    // 拖拽区不包含任何文字（无 "V" / "Vada" 等）
    const dragRegion = screen.getByTestId("window-title-bar-drag");
    expect(dragRegion.textContent).toBe("");
    // 整个标题栏只渲染了控制按钮（无标题区文字）
    expect(container.textContent).not.toContain("Vada");
  });

  it("渲染：拖拽区带有 data-tauri-drag-region 属性", () => {
    render(<WindowTitleBar />);
    const dragRegion = screen.getByTestId("window-title-bar-drag");
    expect(dragRegion).toHaveAttribute("data-tauri-drag-region");
  });

  it("初始 isMaximized=false：最大化按钮 aria-label = 最大化", async () => {
    render(<WindowTitleBar />);
    // 等待 useEffect 中的 isMaximized().then(setIsMaximized) 完成
    await new Promise((r) => setTimeout(r, 0));
    const maximizeBtn = screen.getByTestId("window-title-bar-maximize");
    expect(maximizeBtn).toHaveAttribute("aria-label", "最大化");
  });

  it("交互：点击最小化按钮 → appWindow.minimize() 被调用", async () => {
    render(<WindowTitleBar />);
    fireEvent.click(screen.getByTestId("window-title-bar-minimize"));
    // 异步调用，需要等待 microtask
    await new Promise((r) => setTimeout(r, 0));
    expect(mockMinimize).toHaveBeenCalledTimes(1);
    expect(mockToggleMaximize).not.toHaveBeenCalled();
    expect(mockClose).not.toHaveBeenCalled();
  });

  it("交互：点击最大化按钮 → appWindow.toggleMaximize() 被调用", async () => {
    render(<WindowTitleBar />);
    fireEvent.click(screen.getByTestId("window-title-bar-maximize"));
    await new Promise((r) => setTimeout(r, 0));
    expect(mockToggleMaximize).toHaveBeenCalledTimes(1);
    expect(mockMinimize).not.toHaveBeenCalled();
    expect(mockClose).not.toHaveBeenCalled();
  });

  it("交互：点击关闭按钮 → appWindow.close() 被调用（由 Rust 拦截）", async () => {
    render(<WindowTitleBar />);
    fireEvent.click(screen.getByTestId("window-title-bar-close"));
    await new Promise((r) => setTimeout(r, 0));
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockMinimize).not.toHaveBeenCalled();
    expect(mockToggleMaximize).not.toHaveBeenCalled();
  });

  it("props：rightSlot 渲染在拖拽区与控制按钮之间", () => {
    render(
      <WindowTitleBar
        rightSlot={<button data-testid="custom-slot">工具</button>}
      />,
    );
    const slot = screen.getByTestId("custom-slot");
    expect(slot).toBeInTheDocument();
    // 拖拽区在左，控制按钮在右
    const drag = screen.getByTestId("window-title-bar-drag");
    expect(drag).toBeInTheDocument();
    expect(screen.getByTestId("window-title-bar-close")).toBeInTheDocument();
  });

  it("isMaximized 状态切换：isMaximized 返回 true → 按钮 aria-label = 还原", async () => {
    // 第一次调用返回 true
    mockIsMaximized.mockResolvedValueOnce(true);
    render(<WindowTitleBar />);
    // 等待 useEffect 异步设置状态
    await new Promise((r) => setTimeout(r, 10));
    const maximizeBtn = screen.getByTestId("window-title-bar-maximize");
    expect(maximizeBtn).toHaveAttribute("aria-label", "还原");
  });

  it("卸载：清理 onResized 监听器", async () => {
    const unlistenFn = vi.fn();
    mockOnResized.mockResolvedValue(unlistenFn);
    const { unmount } = render(<WindowTitleBar />);
    // 等待 useEffect 注册监听器
    await new Promise((r) => setTimeout(r, 10));
    unmount();
    // 清理时调用 unlisten
    await new Promise((r) => setTimeout(r, 10));
    expect(unlistenFn).toHaveBeenCalled();
  });

  it("T-3015：占位渲染（不再有 title prop 渲染逻辑）", () => {
    // v2.11.8 起 WindowTitleBar 不再接受 title prop，
    // 即使不传任何 props 也只渲染拖拽区 + 三个按钮（无文字节点）
    const { container } = render(<WindowTitleBar />);
    // 整个标题栏除按钮 aria-label 外无任何文字节点
    const bar = screen.getByTestId("window-title-bar");
    // textContent 不包含 aria-label，因此应为空（拖拽区是空 div，按钮无文字节点）
    expect(bar.textContent).toBe("");
    // 三个按钮的 aria-label 仍然正确
    expect(screen.getByTestId("window-title-bar-minimize")).toHaveAttribute("aria-label", "最小化");
    expect(screen.getByTestId("window-title-bar-maximize")).toHaveAttribute("aria-label", "最大化");
    expect(screen.getByTestId("window-title-bar-close")).toHaveAttribute("aria-label", "关闭");
    // 不存在任何包含 "V" / "Vada" 文字的节点
    expect(container.textContent).not.toContain("Vada");
    expect(container.textContent).not.toMatch(/\bV\b/);
  });
});
