/**
 * useMcpServer hook 测试（v2.13.0 / T-3033）
 *
 * 覆盖 [useMcpServer.ts](file:///d:/Code/Rust/Vada/src/hooks/useMcpServer.ts)：
 * 1. useRestartApiServer() 返回的 mutation 调 `api_server_restart` IPC 命令
 * 2. 错误能透传
 *
 * 使用 Testing Library 的 renderHook 模式 + QueryClientProvider。
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRestartApiServer } from "../useMcpServer";

const mockCall = vi.fn();

vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

function wrap() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return Wrapper;
}

describe("useMcpServer - useRestartApiServer", () => {
  beforeEach(() => {
    mockCall.mockReset();
  });

  it("1. 触发 mutateAsync → 调 api_server_restart IPC 命令", async () => {
    mockCall.mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useRestartApiServer(), {
      wrapper: wrap(),
    });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(mockCall).toHaveBeenCalledWith("api_server_restart");
    expect(mockCall).toHaveBeenCalledTimes(1);
  });

  it("2. 后端错误能透传到前端", async () => {
    const err = new Error("API 绑定失败 127.0.0.1:1421");
    mockCall.mockRejectedValueOnce(err);
    const { result } = renderHook(() => useRestartApiServer(), {
      wrapper: wrap(),
    });

    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toThrow(
        "API 绑定失败 127.0.0.1:1421",
      );
    });

    expect(mockCall).toHaveBeenCalledWith("api_server_restart");
  });

  it("3. 成功后 isSuccess = true", async () => {
    mockCall.mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useRestartApiServer(), {
      wrapper: wrap(),
    });

    await act(async () => {
      await result.current.mutateAsync();
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
  });
});
