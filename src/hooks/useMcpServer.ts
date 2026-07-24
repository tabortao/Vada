/**
 * v2.13.0 / T-3033：MCP 服务相关 hooks
 *
 * 当前仅暴露一个 hook：
 * - useRestartApiServer ：复用 v2.9.0 的 `api_server_restart` IPC 命令。
 *   MCP 启用 / 关闭 / CORS 变更后必须调用此 hook 触发服务重建。
 *
 * 设计原则：
 * - 与 [useApiTokens.ts](file:///d:/Code/Rust/Vada/src/hooks/useApiTokens.ts) 共用
 *   同一份 IPC 命令 `api_server_restart`（API 与 MCP 共享 axum Router，配置变更需整体重启）。
 * - 失败由后端返回错误，前端 catch 后在 McpSection 卡片中显示。
 */

import { useMutation } from "@tanstack/react-query";
import { call } from "@/lib/tauri";

/**
 * 重启 API + MCP 服务
 *
 * 调用方在用户改 `enabled` / `cors_enabled` / `cors_origins` 之后必须调用。
 * 失败由后端返回错误，调用方 catch 后在 UI 中显示给用户。
 *
 * 与 [useRestartApiServer (useApiTokens.ts)](file:///d:/Code/Rust/Vada/src/hooks/useApiTokens.ts) 完全一致；
 * 这里再导出是为了语义清晰（设置页 MCP 分类专用）。
 */
export function useRestartApiServer() {
  return useMutation({
    mutationFn: () => call<void>("api_server_restart"),
  });
}
