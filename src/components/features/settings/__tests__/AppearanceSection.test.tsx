/**
 * AppearanceSection 组件测试（v2.28.0 T-3102）
 *
 * 覆盖：
 * - 渲染 4 个主题选项（浅色 / 深色 / 跟随系统 / 动森风格）
 * - 点击主题选项 → onThemeChange 被调用
 * - 动森风格选项存在且可点击
 * - 当前选中主题有 active 高亮
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AppearanceSection } from "../AppearanceSection";
import type { Theme } from "@/stores/ui";

function renderSection(overrides: { theme?: Theme } = {}) {
  const onThemeChange = vi.fn();
  const onAccentChange = vi.fn();
  const onCloseActionChange = vi.fn();
  const props = {
    theme: (overrides.theme ?? "dark") as Theme,
    onThemeChange,
    accentColor: "#5B5BD6",
    onAccentChange,
    closeAction: "tray" as const,
    onCloseActionChange,
  };
  render(<AppearanceSection {...props} />);
  return { onThemeChange, onAccentChange, onCloseActionChange };
}

describe("AppearanceSection（v2.28.0 T-3102 含动森主题）", () => {
  it("渲染 4 个主题选项（浅色 / 深色 / 跟随系统 / 动森风格）", () => {
    renderSection();
    expect(screen.getByTestId("theme-option-light")).toHaveTextContent("浅色");
    expect(screen.getByTestId("theme-option-dark")).toHaveTextContent("深色");
    expect(screen.getByTestId("theme-option-system")).toHaveTextContent("跟随系统");
    expect(screen.getByTestId("theme-option-animal-island")).toHaveTextContent("动森风格");
  });

  it("点击「动森风格」→ onThemeChange('animal-island')", () => {
    const { onThemeChange } = renderSection();
    fireEvent.click(screen.getByTestId("theme-option-animal-island"));
    expect(onThemeChange).toHaveBeenCalledWith("animal-island");
  });

  it("点击「浅色」→ onThemeChange('light')", () => {
    const { onThemeChange } = renderSection();
    fireEvent.click(screen.getByTestId("theme-option-light"));
    expect(onThemeChange).toHaveBeenCalledWith("light");
  });

  it("当前选中主题有 active 高亮（border-primary）", () => {
    renderSection({ theme: "animal-island" });
    const activeBtn = screen.getByTestId("theme-option-animal-island");
    expect(activeBtn.className).toMatch(/border-primary/);
    expect(activeBtn.className).toMatch(/bg-primary\/10/);
  });

  it("未选中主题无 active 高亮", () => {
    renderSection({ theme: "dark" });
    const inactiveBtn = screen.getByTestId("theme-option-light");
    expect(inactiveBtn.className).not.toMatch(/border-primary/);
    expect(inactiveBtn.className).toMatch(/border-border/);
  });

  it("显示动森风格说明文案", () => {
    renderSection();
    expect(screen.getByText(/动森风格：暖色调/)).toBeInTheDocument();
  });
});
