/**
 * v2.9.0：RESTful API Token 管理 hooks
 *
 * 包含：
 * - useCreateApiToken   ：生成新 Token（仅此次返回完整 token）
 * - useToggleApiToken   ：启用 / 禁用 Token
 * - useDeleteApiToken   ：删除 Token
 * - useRestartApiServer ：重启 API 服务（用户改 enabled/port/bind 后调用）
 */

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/tauri";
import type { ApiToken, Settings } from "@/types/settings";

/**
 * 生成新 API Token
 *
 * 注意：返回的 token 包含完整字符串（仅本次），调用方需立即展示给用户并要求保存。
 */
export function useCreateApiToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      call<ApiToken>("api_token_create", { name }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
  });
}

/**
 * 启用 / 禁用 Token
 */
export function useToggleApiToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      call<void>("api_token_toggle", { id, enabled }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
  });
}

/**
 * 删除 Token（硬删除）
 */
export function useDeleteApiToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call<void>("api_token_delete", { id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
  });
}

/**
 * 重启 API 服务
 *
 * 用户在 ApiSection 改 enabled / port / bind 后必须调用。
 * 失败由后端返回错误，前端 catch 后展示给用户。
 */
export function useRestartApiServer() {
  return useMutation({
    mutationFn: () => call<void>("api_server_restart"),
  });
}

/**
 * 工具函数：把 token 字符串脱敏成 `vada_••••••••xxxx` 形式
 *
 * 完整 token 仅在创建弹窗中显示一次；列表中只显示前 4 字符 + 8 个圆点 + 后 4 字符。
 */
export function maskToken(token: string): string {
  if (token.length <= 12) return "•".repeat(token.length);
  const head = token.slice(0, 6);
  const tail = token.slice(-4);
  return `${head}••••••••${tail}`;
}

/**
 * 工具函数：把 ApiConfig.tokens 中所有 token 字段统一掩码
 * （用于列表展示，避免后端返回时漏处理）
 */
export function maskAllTokens(api: Settings["api"]): Settings["api"] {
  return {
    ...api,
    tokens: api.tokens.map((t) => ({
      ...t,
      token: maskToken(t.token),
    })),
  };
}
