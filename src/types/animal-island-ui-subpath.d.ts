/**
 * animal-island-ui 子路径模块类型声明（v2.28.0 T-3102）
 *
 * 背景：animal-island-ui 的 package.json exports 中 "./es/*" 未映射 types，
 * 直接 `import { Icon } from "animal-island-ui/es/components/Icon/Icon"` 会让
 * TypeScript 报"找不到声明"错误。此文件为子路径补全类型。
 *
 * 为什么用子路径导入：整库 `import { Icon } from "animal-island-ui"` 会触发
 * index.js 加载所有组件（含 Drawer），而 Drawer.js 的 `import "react-dom"`
 * 在 vitest + pnpm 环境下解析失败。子路径导入只加载 Icon 组件，绕过此问题。
 */
declare module "animal-island-ui/es/components/Icon/Icon" {
  import type { FC } from "react";
  import type { IconProps } from "animal-island-ui";
  export const Icon: FC<IconProps>;
}
