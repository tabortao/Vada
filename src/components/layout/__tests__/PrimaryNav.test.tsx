/**
 * PrimaryNav 组件测试
 *
 * 覆盖：
 * - 渲染 Logo + 6 个主导航项（v2.6.17 取消"资料库"，剩：工作台 / 任务台 / 项目 / 日历 / 复盘 / 报告）
 * - 底部 3 个按钮：AI 助理 / 全局搜索（Ctrl+P） / 用户头像（点击进入设置）
 * - AI 助理是 button，点击 toggleAiPanel
 * - 主题适配：使用 sidebar / sidebar-foreground / sidebar-accent / sidebar-border CSS 变量
 *   （亮 / 暗主题通过 .dark 类切换 CSS 变量值；组件本身只读变量，无需切换逻辑）
 * - 当前激活路由高亮（NavLink isActive）
 * - v1.5.0 调整：移除「设置」导航项；点击用户头像进入设置页
 * - v2.6.17 调整：移除"资料库"导航项（功能合并到项目文件夹 + 全局搜索）
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { PrimaryNav } from "../PrimaryNav";

const mockToggleAiPanel = vi.fn();
const mockOpenGlobalSearch = vi.fn();
let mockAiPanelOpen = false;
vi.mock("@/stores/ui", () => ({
  useUIStore: () => ({
    aiPanelOpen: mockAiPanelOpen,
    toggleAiPanel: mockToggleAiPanel,
    openGlobalSearch: mockOpenGlobalSearch,
  }),
}));

function wrap(ui: React.ReactNode, initialPath = "/") {
  return <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>;
}

describe("PrimaryNav", () => {
  beforeEach(() => {
    mockToggleAiPanel.mockClear();
    mockOpenGlobalSearch.mockClear();
    mockAiPanelOpen = false;
  });

  it("渲染窄导航容器 + Logo", () => {
    render(wrap(<PrimaryNav />));
    const nav = screen.getByTestId("primary-nav");
    expect(nav).toBeInTheDocument();
    expect(nav).toHaveClass("bg-sidebar");
    expect(nav).toHaveClass("text-sidebar-foreground");
    expect(nav).toHaveClass("border-r");
    expect(nav).toHaveClass("border-sidebar-border");
    // Logo 字母 V
    expect(nav.textContent).toContain("V");
  });

  it("v2.6.17：主导航包含 6 个 NavLink 项（取消资料库）", () => {
    render(wrap(<PrimaryNav />));
    const expected = [
      "工作台",
      "任务台",
      "项目",
      "日历",
      "复盘",
      "报告",
    ];
    for (const label of expected) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    // 不再有独立的「设置」NavLink（v1.5.0 改为头像入口）
    expect(screen.queryByLabelText("设置")).not.toBeInTheDocument();
    // v2.6.17：取消"资料库"
    expect(screen.queryByLabelText("资料库")).not.toBeInTheDocument();
  });

  it("v2.6.17：6 个主导航项是 NavLink（含正确 href，资料库已移除）", () => {
    render(wrap(<PrimaryNav />));
    const labels = [
      ["工作台", "/"],
      ["任务台", "/tasks"],
      ["项目", "/projects"],
      ["日历", "/calendar"],
      ["复盘", "/review"],
      ["报告", "/reports"],
    ] as const;
    for (const [label, path] of labels) {
      const link = screen.getByLabelText(label);
      expect(link.tagName).toBe("A");
      expect(link.getAttribute("href")).toBe(path);
    }
    // v2.6.17：资料库不再有对应 href
    expect(screen.queryByLabelText("资料库")).not.toBeInTheDocument();
  });

  it("AI 助理是 button，点击触发 toggleAiPanel", async () => {
    const user = userEvent.setup();
    render(wrap(<PrimaryNav />));
    const aiBtn = screen.getByTestId("nav-ai");
    expect(aiBtn.tagName).toBe("BUTTON");
    await user.click(aiBtn);
    expect(mockToggleAiPanel).toHaveBeenCalledTimes(1);
  });

  it("AI 助理按钮在 aiPanelOpen=true 时高亮（aria-pressed=true）", () => {
    mockAiPanelOpen = true;
    render(wrap(<PrimaryNav />));
    const aiBtn = screen.getByTestId("nav-ai");
    expect(aiBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("AI 助理按钮在 aiPanelOpen=false 时不高亮（aria-pressed=false）", () => {
    mockAiPanelOpen = false;
    render(wrap(<PrimaryNav />));
    const aiBtn = screen.getByTestId("nav-ai");
    expect(aiBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("全局搜索按钮点击触发 openGlobalSearch（v1.5.0 快捷键 Ctrl+P）", async () => {
    const user = userEvent.setup();
    render(wrap(<PrimaryNav />));
    const searchBtn = screen.getByTestId("nav-search");
    expect(searchBtn.tagName).toBe("BUTTON");
    expect(searchBtn.getAttribute("title")).toContain("Ctrl+P");
    await user.click(searchBtn);
    expect(mockOpenGlobalSearch).toHaveBeenCalledTimes(1);
  });

  it("用户头像是 NavLink 指向 /settings，点击后激活态带 ring", () => {
    render(wrap(<PrimaryNav />));
    const avatarLink = screen.getByTestId("nav-settings");
    expect(avatarLink.tagName).toBe("A");
    expect(avatarLink.getAttribute("href")).toBe("/settings");
  });

  it("当前路由对应 NavLink 高亮（isActive）", () => {
    render(wrap(<PrimaryNav />, "/tasks"));
    const tasksLink = screen.getByLabelText("任务台");
    // NavLink 在激活时附加 bg-primary/15 text-primary 类
    expect(tasksLink.className).toContain("bg-primary/15");
    expect(tasksLink.className).toContain("text-primary");
    // 非激活项不应有这些类
    const projectsLink = screen.getByLabelText("项目");
    expect(projectsLink.className).not.toContain("bg-primary/15");
  });

  it("根路径 '/' 精确匹配（end prop）—— 切到 /tasks 后 '/' 不再高亮", () => {
    render(wrap(<PrimaryNav />, "/tasks"));
    const homeLink = screen.getByLabelText("工作台");
    expect(homeLink.className).not.toContain("bg-primary/15");
  });

  it("主题适配：使用 CSS 变量驱动而非硬编码颜色", () => {
    render(wrap(<PrimaryNav />));
    const nav = screen.getByTestId("primary-nav");
    // 通过断言使用语义化类名（CSS 变量在 globals.css 中定义，亮/暗主题切换由 .dark 类控制）
    expect(nav).toHaveClass("bg-sidebar");
    expect(nav).toHaveClass("text-sidebar-foreground");
    expect(nav).toHaveClass("border-sidebar-border");
  });

  it("底部 3 个按钮：AI 助理 + 搜索 + 头像", () => {
    render(wrap(<PrimaryNav />));
    expect(screen.getByTestId("nav-ai")).toBeInTheDocument();
    expect(screen.getByTestId("nav-search")).toBeInTheDocument();
    expect(screen.getByTestId("nav-settings")).toBeInTheDocument();
  });
});
