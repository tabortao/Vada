/// <reference types="vitest" />
/**
 * Vitest 测试全局设置
 * - 引入 @testing-library/jest-dom 扩展 expect 能力
 * - 自动清理：每次测试后 unmount React 组件
 * - jsdom polyfill：ResizeObserver（Radix ScrollArea 内部需要）
 */
import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
});

// v2.28.2：已移除 animal-island-ui Icon 的全局 mock
// 原因：ThemedNavIcon 改用 <img> 直接渲染 SVG，不再导入 animal-island-ui 的 Icon 组件，
// 因此无需 mock。如未来重新引入 animal-island-ui 组件，需在此恢复 mock。

// Radix UI ScrollArea 在 useLayoutEffect 里读取 ResizeObserver，
// jsdom 不提供全局 ResizeObserver，所以 mock 一下空实现。
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// jsdom 不提供 matchMedia，部分 Radix 组件依赖
if (typeof window !== "undefined" && !window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

/**
 * v2.5.5 (T-1038)：Radix Select 在 pointerdown 事件中调用 `target.hasPointerCapture`，
 * jsdom 不实现此 API。给 HTMLElement.prototype 打补丁返回 false，行为对齐浏览器（无指针捕获时一致）。
 */
if (
  typeof window !== "undefined" &&
  typeof (window as unknown as { HTMLElement?: { prototype: { hasPointerCapture: unknown } } })
    .HTMLElement !== "undefined"
) {
  const proto = window.HTMLElement.prototype as unknown as {
    hasPointerCapture?: (pointerId: number) => boolean;
    scrollIntoView?: (arg?: boolean | ScrollIntoViewOptions) => void;
  };
  if (typeof proto.hasPointerCapture !== "function") {
    proto.hasPointerCapture = function hasPointerCapture() {
      return false;
    };
  }
  // Radix Select 在打开下拉时调用 `candidate.scrollIntoView` 滚动到当前选中项，
  // jsdom 不实现此 API。给 HTMLElement.prototype 打补丁为空实现。
  if (typeof proto.scrollIntoView !== "function") {
    proto.scrollIntoView = function scrollIntoView() {
      /* noop in jsdom */
    };
  }
}
