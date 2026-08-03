/**
 * UI Store 测试 — applyThemeClass 主题切换逻辑（v2.28.0 T-3102 / v2.28.4 扩展）
 *
 * 覆盖：
 * - light / dark / system 三种基础主题的 .dark 类切换
 * - animal-island 动森主题的 .theme-animal-island 类切换
 * - v2.28.4 新增 4 套莫兰迪/暖色主题的 .theme-xxx 类切换
 * - 自定义亮色主题不与 .dark 叠加（独立亮色系）
 * - 从自定义主题切回普通主题时 .theme-xxx 被正确移除
 * - system 主题通过 matchMedia 判断亮暗
 */
import { describe, it, expect, beforeEach } from "vitest";
import { applyThemeClass } from "../ui";

describe("applyThemeClass（v2.28.0 T-3102 含动森主题 / v2.28.4 新增 4 套莫兰迪主题）", () => {
  beforeEach(() => {
    // 每个测试前清空 html 的 class
    document.documentElement.className = "";
  });

  it("dark 主题 → html 添加 .dark 类", () => {
    applyThemeClass("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(false);
  });

  it("light 主题 → html 移除 .dark 类", () => {
    // 先设为 dark，再切 light
    applyThemeClass("dark");
    applyThemeClass("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(false);
  });

  it("system 主题 + 系统暗色 → html 添加 .dark 类", () => {
    applyThemeClass("system", () => ({ matches: true }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("system 主题 + 系统亮色 → html 移除 .dark 类", () => {
    applyThemeClass("system", () => ({ matches: false }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  // ---- v2.28.0 T-3102：动森主题 ----

  it("animal-island 主题 → html 添加 .theme-animal-island 类", () => {
    applyThemeClass("animal-island");
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(true);
  });

  it("animal-island 主题 → html 不包含 .dark 类（独立亮色系，不叠加）", () => {
    // 先设为 dark，再切 animal-island
    applyThemeClass("dark");
    applyThemeClass("animal-island");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(true);
  });

  it("从 animal-island 切回 dark → .theme-animal-island 被移除", () => {
    applyThemeClass("animal-island");
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(true);
    applyThemeClass("dark");
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("从 animal-island 切回 light → .theme-animal-island 被移除", () => {
    applyThemeClass("animal-island");
    applyThemeClass("light");
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("从 animal-island 切到 system（系统暗色）→ .theme-animal-island 被移除，.dark 被添加", () => {
    applyThemeClass("animal-island");
    applyThemeClass("system", () => ({ matches: true }));
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  // ---- v2.28.4：4 套莫兰迪/暖色主题 ----

  it("morandi-sage 主题 → html 添加 .theme-morandi-sage 类，移除 .dark", () => {
    applyThemeClass("dark");
    applyThemeClass("morandi-sage");
    expect(document.documentElement.classList.contains("theme-morandi-sage")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("morandi-mist 主题 → html 添加 .theme-morandi-mist 类，移除 .dark", () => {
    applyThemeClass("dark");
    applyThemeClass("morandi-mist");
    expect(document.documentElement.classList.contains("theme-morandi-mist")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("warm-almond 主题 → html 添加 .theme-warm-almond 类，移除 .dark", () => {
    applyThemeClass("dark");
    applyThemeClass("warm-almond");
    expect(document.documentElement.classList.contains("theme-warm-almond")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("soft-bean 主题 → html 添加 .theme-soft-bean 类，移除 .dark", () => {
    applyThemeClass("dark");
    applyThemeClass("soft-bean");
    expect(document.documentElement.classList.contains("theme-soft-bean")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("从 morandi-sage 切到 animal-island → 旧主题类被移除，新主题类被添加", () => {
    applyThemeClass("morandi-sage");
    expect(document.documentElement.classList.contains("theme-morandi-sage")).toBe(true);
    applyThemeClass("animal-island");
    expect(document.documentElement.classList.contains("theme-morandi-sage")).toBe(false);
    expect(document.documentElement.classList.contains("theme-animal-island")).toBe(true);
  });

  it("从 warm-almond 切回 dark → .theme-warm-almond 被移除，.dark 被添加", () => {
    applyThemeClass("warm-almond");
    applyThemeClass("dark");
    expect(document.documentElement.classList.contains("theme-warm-almond")).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("从 soft-bean 切回 light → .theme-soft-bean 被移除，.dark 也被移除", () => {
    applyThemeClass("soft-bean");
    applyThemeClass("light");
    expect(document.documentElement.classList.contains("theme-soft-bean")).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
