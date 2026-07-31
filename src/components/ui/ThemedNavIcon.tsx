/**
 * ThemedNavIcon — 主题感知的导航图标包装组件（v2.28.0 T-3102）
 *
 * 职责：
 * - 根据当前主题决定渲染 lucide 图标还是动森彩色 SVG 图标
 * - animal-island 主题 + 提供了 animalIconName → 渲染 <img> 引用动森 SVG
 * - 其他主题 / 未提供 animalIconName → 渲染原 lucide 单色图标
 *
 * 设计要点：
 * - 动森图标是彩色 SVG，颜色不可通过 text-color 控制
 *   这是动森风格的特性，图标本身自带配色，不随 active 状态变色
 * - lucide 图标保持原有 className 驱动的颜色行为（text-muted-foreground 等）
 * - size 统一用数字（px），两种图标都支持
 *
 * v2.28.2 修复：改用 <img> 直接渲染 SVG，替代 animal-island-ui 的 Icon 组件
 * - 原因：animal-island-ui 的 package.json 设置了 "sideEffects": false，
 *   生产构建时 Vite/Rollup 会 tree-shake 掉 Icon 组件的 CSS module（icon.module.css），
 *   导致 background-image 样式丢失；手动在 globals.css 补样式仍受 CSS 优先级 /
 *   加载顺序影响，在 Tauri WebView2 中图标不可见
 * - <img> 直接引用 /animal-icons/xxx.svg（public 目录，Vite 原样复制到 dist），
 *   不依赖 CSS background-image，开发 / 生产模式都稳定可见
 *
 * 用法：
 * ```tsx
 * <ThemedNavIcon LucideIcon={LayoutDashboard} animalIconName="icon-map" size={20} />
 * ```
 *
 * 参考：docs/Reference/ThinkFlow/CLAUDE.md（animal-island-ui Icon 组件用法）
 */
import type { LucideIcon } from "lucide-react";
import type { IconName } from "animal-island-ui";
import { useUIStore } from "@/stores/ui";
import { cn } from "@/lib/cn";

/**
 * 动森图标名 → SVG 路径映射
 *
 * SVG 文件位于 public/animal-icons/，Vite 原样复制到 dist/animal-icons/。
 * 文件名与 animal-island-ui 的 ICON_LIST 对应（去掉构建 hash 后缀），
 * 源文件来自 node_modules/animal-island-ui/dist/files/icon-*.svg。
 */
const ANIMAL_ICON_SRC: Record<string, string> = {
  "icon-miles": "/animal-icons/icon-miles.svg",
  "icon-camera": "/animal-icons/icon-camera.svg",
  "icon-chat": "/animal-icons/icon-chat.svg",
  "icon-critterpedia": "/animal-icons/icon-critterpedia.svg",
  "icon-design": "/animal-icons/icon-design.svg",
  "icon-diy": "/animal-icons/icon-diy.svg",
  "icon-helicopter": "/animal-icons/icon-helicopter.svg",
  "icon-map": "/animal-icons/icon-map.svg",
  "icon-shopping": "/animal-icons/icon-shopping.svg",
  "icon-variant": "/animal-icons/icon-variant.svg",
};

export interface ThemedNavIconProps {
  /** lucide 图标组件（light/dark/system 主题用） */
  LucideIcon: LucideIcon;
  /** 动森图标名（animal-island 主题用；未提供则始终用 lucide） */
  animalIconName?: IconName;
  /** 图标尺寸（px），默认 20 */
  size?: number;
  /** 附加 className（lucide 用于颜色，动森图标用于布局） */
  className?: string;
  /** 可访问性：动森 <img> 用 aria-hidden + alt="" 隐藏装饰性图标 */
  "aria-hidden"?: boolean | "true" | "false";
}

export function ThemedNavIcon({
  LucideIcon,
  animalIconName,
  size = 20,
  className,
  ...rest
}: ThemedNavIconProps) {
  const theme = useUIStore((s) => s.theme);

  // 动森主题 + 提供了动森图标名 → 渲染 <img>（直接引用 SVG 文件）
  // 用 <img> 替代 CSS background-image，避免 tree-shake 和 CSS 优先级问题
  if (theme === "animal-island" && animalIconName) {
    const src = ANIMAL_ICON_SRC[animalIconName];
    if (src) {
      return (
        <img
          src={src}
          alt=""
          aria-hidden={rest["aria-hidden"] ?? true}
          width={size}
          height={size}
          className={cn("inline-block select-none", className)}
          style={{ width: size, height: size, objectFit: "contain" }}
          draggable={false}
        />
      );
    }
  }

  // 其他情况 → 渲染 lucide 图标（保持原有颜色行为）
  return <LucideIcon size={size} className={className} />;
}
