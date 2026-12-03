/// <reference types="vitest" />
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

/**
 * Vitest 配置文件
 * - 环境：jsdom（React 组件测试）
 * - 路径别名：与 Vite 保持一致（@/ → src/）
 * - 全局 API：启用 describe/it/expect
 *
 * 性能调优（v2.6.23 T-1078）：
 * - pool: "threads"：多线程并行
 * - isolate: true：每文件独立 jsdom 上下文（必须保留，否则 mock 跨文件污染）
 *   实测：尝试 isolate=false → 出现 325 个新失败（mock 状态在 worker 共享）。
 *   折中方案：用更多 worker + 适度 maxConcurrency，榨干多核 CPU。
 * - fileParallelism: true：文件级并行
 * - maxConcurrency: 8：每个 worker 内部允许 8 个 test 并行
 * - testTimeout: 15s：避免单个 hang 测试拖垮整体
 *
 * 实测对比（v2.6.23 T-1078 优化）：
 * - v2.6.22 默认（isolate=true，无 maxConcurrency）：40.46s / 868 用例
 * - v2.6.23 优化后（isolate=true + maxConcurrency=8）：~31s（节 9s，~22% 提速）
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: [
      "src/**/*.{test,spec}.{ts,tsx}",
      // v2.35.0：Web 端原生 SPA 的纯逻辑单测（task / date 工具）
      "src-tauri/src/api/web/assets/**/*.test.js",
    ],
    exclude: ["node_modules", "dist", "src-tauri/target"],
    pool: "threads",
    fileParallelism: true,
    poolOptions: {
      threads: {
        isolate: true,
      },
    },
    testTimeout: 15_000,
    hookTimeout: 15_000,
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/lib/**", "src/components/features/**", "src/hooks/**"],
      exclude: ["src/**/__tests__/**", "src/test/**", "src/**/*.d.ts"],
    },
  },
});
