/**
 * AppShell 组件测试（v2.8.0：Ctrl+K 全局搜索快捷键）
 *
 * 覆盖：
 * - Ctrl+K 打开全局搜索（v2.8.0：从 Ctrl+P 改为 Ctrl+K）
 * - Ctrl+Shift+K / Ctrl+Alt+K 不触发（v2.8.0：仅 Ctrl/Cmd+K）
 * - 单纯按 K 也不触发（必须带 Ctrl/Cmd）
 * - Cmd+K（mac 风格 metaKey）也能打开
 * - AppShell 整体渲染：主区域 + 侧边栏 + 顶部 TopBar
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { AppShell } from "../AppShell";

// T-3014 / v2.11.7：AppShell 引入 WindowTitleBar，需要 mock Tauri webviewWindow API
// （AppShell 测的是 keyboard / 渲染，不依赖真实窗口控制；mock 即可）
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  getCurrentWebviewWindow: () => ({
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    close: vi.fn(),
    isMaximized: vi.fn().mockResolvedValue(false),
    onResized: vi.fn().mockResolvedValue(() => {}),
  }),
}));

// v2.8.0：需要 QueryClientProvider 包裹（PrimaryNav / GlobalSearch 内部用 useSettings 等 hook）
function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

// mock 所有依赖 hook（避免拉起 QueryClient 和 Tauri API）
const mockOpenGlobalSearch = vi.fn();
const mockCloseGlobalSearch = vi.fn();
let mockGlobalSearchOpen = false;
let mockProjects: unknown[] = [];
let mockTasks: unknown[] = [];
let mockProjectNotes: unknown[] = [];
let mockProjectReviews: unknown[] = [];
let mockReviews: unknown[] = [];
let mockReports: unknown[] = [];

vi.mock("@/stores/ui", () => ({
  useUIStore: () => ({
    secondaryPanelOpen: true,
    globalSearchOpen: mockGlobalSearchOpen,
    openGlobalSearch: mockOpenGlobalSearch,
    closeGlobalSearch: mockCloseGlobalSearch,
  }),
}));
vi.mock("@/hooks/useProjects", () => ({
  useProjects: () => ({ data: mockProjects }),
}));
vi.mock("@/hooks/useTasks", () => ({
  useTasks: () => ({ data: mockTasks }),
}));
vi.mock("@/hooks/useProjectNotes", () => ({
  useProjectNoteList: () => ({ data: mockProjectNotes }),
}));
vi.mock("@/hooks/useProjectReviews", () => ({
  useProjectReviewList: () => ({ data: mockProjectReviews }),
}));
vi.mock("@/hooks/useReviews", () => ({
  useReviewList: () => ({ data: mockReviews }),
}));
vi.mock("@/hooks/useReports", () => ({
  useReportList: () => ({ data: mockReports }),
}));
vi.mock("@/hooks/useAttachments", () => ({
  useAttachmentList: () => ({ data: [] }),
  useUploadAttachment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteAttachment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useOpenAttachment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useOpenAttachmentLocation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRenameAttachment: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe("AppShell", () => {
  beforeEach(() => {
    mockOpenGlobalSearch.mockClear();
    mockCloseGlobalSearch.mockClear();
    mockGlobalSearchOpen = false;
    mockProjects = [];
    mockTasks = [];
    mockProjectNotes = [];
    mockProjectReviews = [];
    mockReviews = [];
    mockReports = [];
  });

  it("v2.8.0：Ctrl+K 打开全局搜索（不再响应 Ctrl+P）", () => {
    renderWithProviders(
      <AppShell>
        <div data-testid="child">child</div>
      </AppShell>,
    );
    // Ctrl+K 触发
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
    );
    expect(mockOpenGlobalSearch).toHaveBeenCalledTimes(1);
  });

  it("v2.8.0：Ctrl+P 不再触发全局搜索（已迁移到 Ctrl+K）", () => {
    renderWithProviders(
      <AppShell>
        <div>child</div>
      </AppShell>,
    );
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "p", ctrlKey: true }),
    );
    expect(mockOpenGlobalSearch).not.toHaveBeenCalled();
  });

  it("v2.8.0：单纯按 K 不触发（必须带 Ctrl/Cmd）", () => {
    renderWithProviders(
      <AppShell>
        <div>child</div>
      </AppShell>,
    );
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "k" }));
    expect(mockOpenGlobalSearch).not.toHaveBeenCalled();
  });

  it("v2.8.0：Ctrl+Shift+K 不触发（仅裸 Ctrl/Cmd+K）", () => {
    renderWithProviders(
      <AppShell>
        <div>child</div>
      </AppShell>,
    );
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "K", ctrlKey: true, shiftKey: true }),
    );
    expect(mockOpenGlobalSearch).not.toHaveBeenCalled();
  });

  it("v2.8.0：Cmd+K（metaKey）也能触发", () => {
    renderWithProviders(
      <AppShell>
        <div>child</div>
      </AppShell>,
    );
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", metaKey: true }),
    );
    expect(mockOpenGlobalSearch).toHaveBeenCalledTimes(1);
  });

  it("渲染子节点 + PrimaryNav", () => {
    renderWithProviders(
      <AppShell>
        <div data-testid="child">child content</div>
      </AppShell>,
    );
    expect(screen.getByTestId("primary-nav")).toBeInTheDocument();
    expect(screen.getByTestId("child")).toBeInTheDocument();
  });

  it("v2.8.0：传入 secondary 时渲染二级面板", () => {
    renderWithProviders(
      <AppShell secondary={<div data-testid="secondary">sec</div>}>
        <div>child</div>
      </AppShell>,
    );
    expect(screen.getByTestId("secondary")).toBeInTheDocument();
  });
});
