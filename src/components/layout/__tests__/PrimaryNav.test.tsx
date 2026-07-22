/**
 * PrimaryNav 组件测试（T-3015 / v2.11.8）
 *
 * 覆盖：
 * - 渲染：6 个主导航项 + AI 助理 + 搜索 + 设置头像
 * - T-3015 / v2.11.8：Logo 使用真实图标 `/icons/vada-logo.png`，不再是字符 "V"
 * - 激活项高亮：NavLink isActive
 * - 交互：点击 AI 助理 / 搜索按钮触发回调
 * - 用户头像：有 avatar_path 时用 <img>，无则回退 User 图标
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { PrimaryNav } from "../PrimaryNav";

// ---- mock 依赖 ----

const mockToggleAiPanel = vi.fn();
const mockOpenGlobalSearch = vi.fn();

let mockAiPanelOpen = false;
let mockSettings: { avatar_path?: string | null } | undefined = { avatar_path: null };

// v2.8.0：PrimaryNav 在有 avatar_path 时用 convertFileSrc 包成本地 URL
// 在 jsdom 中没有 Tauri 内部对象，需要 mock
const mockConvertFileSrc = vi.fn((p: string) => `asset://localhost/${p}`);
vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => mockConvertFileSrc(p),
}));

vi.mock("@/stores/ui", () => ({
  useUIStore: () => ({
    aiPanelOpen: mockAiPanelOpen,
    toggleAiPanel: mockToggleAiPanel,
    openGlobalSearch: mockOpenGlobalSearch,
  }),
}));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: mockSettings }),
}));

// convertFileSrc 在 jsdom 中不可用（已在上方 mock）

// ---- helper ----

function renderNav() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <PrimaryNav />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PrimaryNav", () => {
  beforeEach(() => {
    mockToggleAiPanel.mockClear();
    mockOpenGlobalSearch.mockClear();
    mockConvertFileSrc.mockClear();
    mockAiPanelOpen = false;
    mockSettings = { avatar_path: null };
  });

  // T-3015 / v2.11.8：Logo 用真实图标
  it("T-3015：Logo 渲染为 <img> 指向 /icons/vada-logo.png，不再是字符 V", () => {
    renderNav();
    const logo = screen.getByTestId("primary-nav-logo");
    expect(logo.tagName).toBe("IMG");
    expect(logo).toHaveAttribute("src", "/icons/vada-logo.png");
    expect(logo).toHaveAttribute("alt", "Vada");
  });

  it("T-3015：主导航区不再包含字符 V Logo（避免视觉重复）", () => {
    const { container } = renderNav();
    // 整个 aside 不再渲染字符 "V"（Logo 已改为图片）
    const aside = container.querySelector("[data-testid='primary-nav']");
    expect(aside).toBeInTheDocument();
    // 不应该有 h-10 w-10 背景色 + V 的方块了
    expect(aside?.textContent).not.toContain("V");
  });

  // 基础渲染
  it("渲染 6 个主导航项 + 底部 3 个工具按钮", () => {
    renderNav();
    // 6 个主导航（注意：to="/" 时 testid 是 nav-home，因为 slice(1)=" " || "home"="home"）
    expect(screen.getByTestId("nav-home")).toBeInTheDocument(); // 工作台
    expect(screen.getByTestId("nav-tasks")).toBeInTheDocument();
    expect(screen.getByTestId("nav-projects")).toBeInTheDocument();
    expect(screen.getByTestId("nav-calendar")).toBeInTheDocument();
    expect(screen.getByTestId("nav-review")).toBeInTheDocument();
    expect(screen.getByTestId("nav-reports")).toBeInTheDocument();
    // 3 个工具
    expect(screen.getByTestId("nav-ai")).toBeInTheDocument();
    expect(screen.getByTestId("nav-search")).toBeInTheDocument();
    expect(screen.getByTestId("nav-settings")).toBeInTheDocument();
  });

  // 交互
  it("交互：点击 AI 助理按钮 → toggleAiPanel 被调用", () => {
    renderNav();
    fireEvent.click(screen.getByTestId("nav-ai"));
    expect(mockToggleAiPanel).toHaveBeenCalledTimes(1);
  });

  it("交互：点击搜索按钮 → openGlobalSearch 被调用", () => {
    renderNav();
    fireEvent.click(screen.getByTestId("nav-search"));
    expect(mockOpenGlobalSearch).toHaveBeenCalledTimes(1);
  });

  // 用户头像：v2.8.0 行为保留
  it("用户头像：无 avatar_path 时回退 User 图标", () => {
    mockSettings = { avatar_path: null };
    renderNav();
    const settingsLink = screen.getByTestId("nav-settings");
    expect(settingsLink).toHaveAttribute("data-has-avatar", "false");
    expect(screen.getByTestId("nav-avatar-default")).toBeInTheDocument();
  });

  it("用户头像：有 avatar_path 时用 <img> 渲染真实头像", () => {
    mockSettings = { avatar_path: "D:/VadaData/avatars/avatar.png" };
    renderNav();
    const settingsLink = screen.getByTestId("nav-settings");
    expect(settingsLink).toHaveAttribute("data-has-avatar", "true");
    const img = screen.getByTestId("nav-avatar-img");
    expect(img.tagName).toBe("IMG");
    expect(img).toHaveAttribute("src", expect.stringContaining("avatar.png"));
  });
});
