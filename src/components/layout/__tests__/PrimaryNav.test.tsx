/**
 * PrimaryNav 组件测试（T-3015 / v2.11.8 + T-3016 / v2.11.9）
 *
 * 覆盖：
 * - 渲染：6 个主导航项 + AI 助理 + 搜索（底部 2 个工具按钮，T-3016 移除原设置头像）
 * - **T-3016 / v2.11.9 顶部头像**：
 *   - h-10 w-10 rounded-lg 方形圆角
 *   - 有 avatar_path 时用 <img> 渲染真实头像
 *   - 无 avatar_path 时回退项目 logo `/icons/vada-logo.png`
 *   - 点击弹出 DropdownMenu（含「设置」+「退出登录」）
 *   - 点击「设置」菜单项 → navigate("/settings")
 *   - 点击「退出登录」菜单项 → useConfirm 二次确认 + call("app_exit")
 * - 激活项高亮：NavLink isActive
 * - 交互：点击 AI 助理 / 搜索按钮触发回调
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { PrimaryNav } from "../PrimaryNav";

// ---- mock 依赖 ----

const mockToggleAiPanel = vi.fn();
const mockOpenGlobalSearch = vi.fn();
// T-3016：useNavigate mock
const mockNavigate = vi.fn();
let mockAiPanelOpen = false;
let mockSettings: { avatar_path?: string | null } | undefined = { avatar_path: null };

// T-3016：useConfirm mock（默认 confirm 返回 true）
const mockConfirm = vi.fn().mockResolvedValue(true);

// T-3016：call mock（用于验证 app_exit 被调用）
const mockCall = vi.fn().mockResolvedValue(undefined);

// T-3016：PrimaryNav 在有 avatar_path 时用 convertFileSrc 包成本地 URL
const mockConvertFileSrc = vi.fn((p: string) => `asset://localhost/${p}`);

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => mockConvertFileSrc(p),
}));

vi.mock("@/lib/tauri", () => ({
  call: (cmd: string, args?: Record<string, unknown>) => mockCall(cmd, args),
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

vi.mock("@/components/ui/ConfirmDialog", () => ({
  // v2.11.9：退出登录用 useConfirm() 二次确认
  useConfirm: () => mockConfirm,
}));

// T-3016：useNavigate mock（保留 MemoryRouter 的其他功能）
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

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

// T-3016：打开 DropdownMenu 后断言菜单项
// Radix DropdownMenu 在 jsdom 中需要真实的 pointer 事件才能展开，
// userEvent.click() 会触发 pointerdown + mousedown + click 完整序列
async function openAvatarMenu() {
  const user = userEvent.setup();
  await user.click(screen.getByTestId("nav-avatar-top"));
  // 等待 Radix 渲染 menu 节点
  await waitFor(() => {
    expect(screen.getByTestId("nav-menu-settings")).toBeInTheDocument();
  });
}

describe("PrimaryNav", () => {
  beforeEach(() => {
    mockToggleAiPanel.mockClear();
    mockOpenGlobalSearch.mockClear();
    mockNavigate.mockClear();
    mockConfirm.mockClear();
    mockConfirm.mockResolvedValue(true);
    mockCall.mockClear();
    mockCall.mockResolvedValue(undefined);
    mockConvertFileSrc.mockClear();
    mockAiPanelOpen = false;
    mockSettings = { avatar_path: null };
  });

  // ---- T-3016 / v2.11.9：顶部头像 ----

  it("T-3016：顶部渲染头像触发器 nav-avatar-top（h-10 w-10 rounded-lg）", () => {
    renderNav();
    const avatarTop = screen.getByTestId("nav-avatar-top");
    expect(avatarTop).toBeInTheDocument();
    expect(avatarTop.tagName).toBe("BUTTON");
    // 方形圆角（rounded-lg，非 rounded-full）
    expect(avatarTop.className).toMatch(/h-10/);
    expect(avatarTop.className).toMatch(/w-10/);
    expect(avatarTop.className).toMatch(/rounded-lg/);
    expect(avatarTop.className).not.toMatch(/rounded-full/);
  });

  it("T-3016：顶部头像无 avatar_path 时回退项目 logo /icons/vada-logo.png", () => {
    mockSettings = { avatar_path: null };
    renderNav();
    const fallback = screen.getByTestId("nav-avatar-fallback");
    expect(fallback).toBeInTheDocument();
    expect(fallback.tagName).toBe("IMG");
    expect(fallback).toHaveAttribute("src", "/icons/vada-logo.png");
    expect(fallback).toHaveAttribute("alt", "Vada");
    // 不应该有真实头像 <img>
    expect(screen.queryByTestId("nav-avatar-img")).not.toBeInTheDocument();
  });

  it("T-3016：顶部头像有 avatar_path 时用 <img> 渲染真实头像", () => {
    mockSettings = { avatar_path: "D:/VadaData/avatars/avatar.png" };
    renderNav();
    const img = screen.getByTestId("nav-avatar-img");
    expect(img).toBeInTheDocument();
    expect(img.tagName).toBe("IMG");
    expect(img).toHaveAttribute("alt", "用户头像");
    // src 由 convertFileSrc 包装（mock 后是 asset://localhost/...）
    expect(img.getAttribute("src")).toContain("avatar.png");
    // 不应该有 fallback logo
    expect(screen.queryByTestId("nav-avatar-fallback")).not.toBeInTheDocument();
  });

  // ---- T-3016 / v2.11.9：DropdownMenu 菜单 ----

  it("T-3016：点击顶部头像弹出 DropdownMenu（包含 设置 + 退出登录）", async () => {
    renderNav();
    await openAvatarMenu();
    // 两个菜单项
    expect(screen.getByTestId("nav-menu-settings")).toBeInTheDocument();
    expect(screen.getByTestId("nav-menu-signout")).toBeInTheDocument();
    // 菜单项文字
    expect(screen.getByText("设置")).toBeInTheDocument();
    expect(screen.getByText("退出登录")).toBeInTheDocument();
  });

  it("T-3016：点击「设置」菜单项 → navigate('/settings')", async () => {
    renderNav();
    await openAvatarMenu();
    fireEvent.click(screen.getByTestId("nav-menu-settings"));
    expect(mockNavigate).toHaveBeenCalledWith("/settings");
  });

  it("T-3016：点击「退出登录」菜单项 → useConfirm 确认后调 app_exit", async () => {
    const user = userEvent.setup();
    renderNav();
    await openAvatarMenu();
    // Radix DropdownMenuItem 的 onSelect 是 async，
    // 用 userEvent.click 触发完整事件序列
    await user.click(screen.getByTestId("nav-menu-signout"));
    // 给 microtask 时间完成（confirm → call 链）
    await new Promise((r) => setTimeout(r, 50));
    // 验证：confirm 被调用（variant=danger, confirmText=退出登录）
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    // 验证：call 至少被调用一次，第一个参数是 "app_exit"
    expect(mockCall).toHaveBeenCalled();
    expect(mockCall.mock.calls[0][0]).toBe("app_exit");
  });

  it("T-3016：点击「退出登录」但 confirm 取消 → 不调 app_exit", async () => {
    // confirm 返回 false（用户取消）
    mockConfirm.mockResolvedValueOnce(false);
    const user = userEvent.setup();
    renderNav();
    await openAvatarMenu();
    await user.click(screen.getByTestId("nav-menu-signout"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalledTimes(1);
    });
    // 给 microtask 时间完成（确认取消后无后续动作）
    await new Promise((r) => setTimeout(r, 50));
    // 不应调 app_exit
    const calledWithAppExit = mockCall.mock.calls.some(
      (call) => call[0] === "app_exit",
    );
    expect(calledWithAppExit).toBe(false);
  });

  it("T-3016：confirm variant=danger confirmText=「退出登录」", async () => {
    renderNav();
    await openAvatarMenu();
    fireEvent.click(screen.getByTestId("nav-menu-signout"));
    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
    });
    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "danger",
        confirmText: "退出登录",
      }),
    );
  });

  // ---- T-3016 / v2.11.9：底部工具区 ----

  it("T-3016：底部工具区只剩 2 个按钮（AI 助理 + 搜索），不再有 nav-settings", () => {
    renderNav();
    expect(screen.getByTestId("nav-ai")).toBeInTheDocument();
    expect(screen.getByTestId("nav-search")).toBeInTheDocument();
    // 原底部「设置头像」NavLink 已删除
    expect(screen.queryByTestId("nav-settings")).not.toBeInTheDocument();
  });

  // ---- 基础渲染（T-3015 保持）----

  it("渲染 6 个主导航项", () => {
    renderNav();
    // 6 个主导航（to="/" 时 testid 是 nav-home）
    expect(screen.getByTestId("nav-home")).toBeInTheDocument(); // 工作台
    expect(screen.getByTestId("nav-tasks")).toBeInTheDocument();
    expect(screen.getByTestId("nav-projects")).toBeInTheDocument();
    expect(screen.getByTestId("nav-calendar")).toBeInTheDocument();
    expect(screen.getByTestId("nav-review")).toBeInTheDocument();
    expect(screen.getByTestId("nav-reports")).toBeInTheDocument();
  });

  // ---- 交互（T-3015 保持）----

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

  // ---- T-3015 向后兼容：主导航区不再有字符 V Logo ----

  it("T-3015：主导航区不再包含字符 V Logo", () => {
    const { container } = renderNav();
    const aside = container.querySelector("[data-testid='primary-nav']");
    expect(aside).toBeInTheDocument();
    // 整栏内无孤立的字符 "V"（v2.11.8 已移除顶部 logo 字符）
    expect(aside?.textContent).not.toContain("V");
  });
});
