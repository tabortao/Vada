/**
 * 任务评论 IPC 参数测试（v2.30.0）
 *
 * Tauri 命令参数按 camelCase 映射 Rust 的 snake_case，
 * 列表必须传 `taskId`，新建通过 `input` 对象传递 snake_case 字段。
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCall = vi.fn();
vi.mock("@/lib/tauri", () => ({
  call: (...args: unknown[]) => mockCall(...args),
}));

import {
  useCreateTaskComment,
  useDeleteTaskComment,
  useTaskComments,
} from "@/hooks/useTaskComments";

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  mockCall.mockReset();
  mockCall.mockResolvedValue([]);
});

describe("useTaskComments", () => {
  it("列表使用 taskId", async () => {
    renderHook(() => useTaskComments("t1"), { wrapper: makeWrapper() });
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("task_comment_list", {
        taskId: "t1",
      }),
    );
  });

  it("taskId 为空时不请求", () => {
    renderHook(() => useTaskComments(undefined), { wrapper: makeWrapper() });
    expect(mockCall).not.toHaveBeenCalled();
  });

  it("新建评论通过 input 传递 task_id + content", async () => {
    mockCall.mockResolvedValue({
      id: "c1",
      task_id: "t1",
      content: "新评论",
      created_at: "2026-10-21T10:00:00+08:00",
    });
    const { result } = renderHook(() => useCreateTaskComment(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({ task_id: "t1", content: "新评论" });
    });

    expect(mockCall).toHaveBeenCalledWith("task_comment_create", {
      input: { task_id: "t1", content: "新评论" },
    });
  });

  it("删除评论使用 id", async () => {
    mockCall.mockResolvedValue(undefined);
    const { result } = renderHook(() => useDeleteTaskComment(), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.mutateAsync({ id: "c1", taskId: "t1" });
    });

    expect(mockCall).toHaveBeenCalledWith("task_comment_delete", { id: "c1" });
  });
});
