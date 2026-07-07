/// <reference types="vitest" />
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

/**
 * Vitest 配置文件
 * - 环境：jsdom（React 组件测试）
 * - 路径别名：与 Vite 保持一致（@/ → src/）
 * - 全局 API：启用 describe/it/expect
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
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", "dist", "src-tauri"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/lib/**", "src/components/features/**", "src/hooks/**"],
      exclude: ["src/**/__tests__/**", "src/test/**", "src/**/*.d.ts"],
    },
  },
});
