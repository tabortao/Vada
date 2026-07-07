/// <reference types="vitest" />
/**
 * Vitest 测试全局设置
 * - 引入 @testing-library/jest-dom 扩展 expect 能力
 * - 自动清理：每次测试后 unmount React 组件
 */
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
});
