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
