/**
 * ThemedNavIcon 组件测试（v2.28.0 T-3102 / v2.28.2 修复）
 *
 * 覆盖：
 * - dark / light / system 主题 → 渲染 lucide 图标
 * - animal-island 主题 + 提供 animalIconName → 渲染 <img>（动森彩色 SVG）
 * - animal-island 主题 + 未提供 animalIconName → 回退渲染 lucide 图标
 * - size prop 正确传递给两种图标
 *
 * v2.28.2：动森图标改用 <img> 直接渲染 SVG（替代 animal-island-ui 的 Icon 组件），
 * 避免 CSS module 被 tree-shake 导致图标不可见。测试改用 img[src*='animal-icons']
 * 选择器判定。
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import { LayoutDashboard, Search } from "lucide-react";
import { ThemedNavIcon } from "../ThemedNavIcon";

// mock useUIStore 的 theme 值
let mockTheme: "light" | "dark" | "system" | "animal-island" = "dark";

vi.mock("@/stores/ui", () => ({
  useUIStore: (selector: (s: { theme: typeof mockTheme }) => unknown) =>
    selector({ theme: mockTheme }),
}));

describe("ThemedNavIcon（v2.28.0 T-3102）", () => {
  beforeEach(() => {
    mockTheme = "dark";
  });

  it("dark 主题 → 渲染 lucide 图标（svg）", () => {
    const { container } = render(
      <ThemedNavIcon LucideIcon={LayoutDashboard} animalIconName="icon-map" size={20} />,
    );
    // lucide 图标渲染为 <svg>
    expect(container.querySelector("svg")).toBeInTheDocument();
    // 不应该渲染动森 <img>
    expect(container.querySelector("img[src*='animal-icons']")).not.toBeInTheDocument();
  });

  it("light 主题 → 渲染 lucide 图标", () => {
    mockTheme = "light";
    const { container } = render(
      <ThemedNavIcon LucideIcon={LayoutDashboard} animalIconName="icon-map" />,
    );
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("system 主题 → 渲染 lucide 图标", () => {
    mockTheme = "system";
    const { container } = render(
      <ThemedNavIcon LucideIcon={Search} animalIconName="icon-helicopter" />,
    );
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("animal-island 主题 + 提供 animalIconName → 渲染动森 <img>", () => {
    mockTheme = "animal-island";
    const { container } = render(
      <ThemedNavIcon LucideIcon={LayoutDashboard} animalIconName="icon-map" size={20} />,
    );
    // 动森图标渲染为 <img>，src 指向 /animal-icons/icon-map.svg
    const img = container.querySelector("img[src*='animal-icons']");
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "/animal-icons/icon-map.svg");
    // 不应该渲染 lucide svg
    expect(container.querySelector("svg")).not.toBeInTheDocument();
  });

  it("animal-island 主题 + 未提供 animalIconName → 回退渲染 lucide 图标", () => {
    mockTheme = "animal-island";
    const { container } = render(
      <ThemedNavIcon LucideIcon={LayoutDashboard} size={20} />,
    );
    // 没有 animalIconName 时，即使动森主题也用 lucide
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect(container.querySelector("img[src*='animal-icons']")).not.toBeInTheDocument();
  });

  it("size prop 传递给 lucide 图标（width/height 属性）", () => {
    const { container } = render(
      <ThemedNavIcon LucideIcon={LayoutDashboard} animalIconName="icon-map" size={24} />,
    );
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("width", "24");
    expect(svg).toHaveAttribute("height", "24");
  });

  it("size prop 传递给动森 <img>（width/height 属性 + style）", () => {
    mockTheme = "animal-island";
    const { container } = render(
      <ThemedNavIcon LucideIcon={LayoutDashboard} animalIconName="icon-map" size={18} />,
    );
    const img = container.querySelector("img[src*='animal-icons']");
    expect(img).toHaveAttribute("width", "18");
    expect(img).toHaveAttribute("height", "18");
    expect(img).toHaveStyle({ width: "18px", height: "18px" });
  });

  it("默认 size=20（未传 size prop 时）", () => {
    const { container } = render(
      <ThemedNavIcon LucideIcon={LayoutDashboard} animalIconName="icon-map" />,
    );
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("width", "20");
    expect(svg).toHaveAttribute("height", "20");
  });

  it("动森 <img> 设置 aria-hidden + alt='' （装饰性图标）", () => {
    mockTheme = "animal-island";
    const { container } = render(
      <ThemedNavIcon LucideIcon={LayoutDashboard} animalIconName="icon-map" size={20} />,
    );
    const img = container.querySelector("img[src*='animal-icons']");
    expect(img).toHaveAttribute("aria-hidden", "true");
    expect(img).toHaveAttribute("alt", "");
  });
});
