/**
 * 项目文档 IPC 参数回归测试（v2.29.1）
 *
 * Tauri 命令参数默认按 camelCase 映射 Rust 的 snake_case 参数。
 * 若把 `project_id` / `doc_id` 直接传给 invoke，多词参数会报「缺少字段」，
 * 表现为：新建页面成功，但列表 / 版本 / 关联任务全部加载失败（界面空白）。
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
  useDocTasks,
  useLinkDocTask,
  useProjectDocVersion,
  useProjectDocVersions,
  useProjectDocs,
  useRestoreProjectDocVersion,
  useTaskDocLinks,
  useUnlinkDocTask,
} from "@/hooks/useProjectDocs";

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

describe("useProjectDocs IPC 参数命名", () => {
  it("列表使用 projectId", async () => {
    renderHook(() => useProjectDocs("p1"), { wrapper: makeWrapper() });
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("project_doc_list", { projectId: "p1" }),
    );
  });

  it("版本列表使用 docId", async () => {
    renderHook(() => useProjectDocVersions("d1"), { wrapper: makeWrapper() });
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("project_doc_version_list", { docId: "d1" }),
    );
  });

  it("版本详情使用 versionId", async () => {
    renderHook(() => useProjectDocVersion("v1"), { wrapper: makeWrapper() });
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("project_doc_version_get", { versionId: "v1" }),
    );
  });

  it("文档关联任务使用 docId", async () => {
    renderHook(() => useDocTasks("d1"), { wrapper: makeWrapper() });
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("project_doc_tasks", { docId: "d1" }),
    );
  });

  it("任务关联文档使用 taskId", async () => {
    renderHook(() => useTaskDocLinks("t1"), { wrapper: makeWrapper() });
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith("task_doc_links", { taskId: "t1" }),
    );
  });

  it("建立关联使用 docId + taskId", async () => {
    const { result } = renderHook(() => useLinkDocTask(), { wrapper: makeWrapper() });
    await act(async () => {
      await result.current.mutateAsync({ doc_id: "d1", task_id: "t1" });
    });
    expect(mockCall).toHaveBeenCalledWith("project_doc_link_task", {
      docId: "d1",
      taskId: "t1",
    });
  });

  it("取消关联使用 docId + taskId", async () => {
    const { result } = renderHook(() => useUnlinkDocTask(), { wrapper: makeWrapper() });
    await act(async () => {
      await result.current.mutateAsync({ doc_id: "d1", task_id: "t1" });
    });
    expect(mockCall).toHaveBeenCalledWith("project_doc_unlink_task", {
      docId: "d1",
      taskId: "t1",
    });
  });

  it("版本恢复使用 versionId + baseVersion", async () => {
    mockCall.mockResolvedValue({
      id: "d1",
      project_id: "p1",
      parent_id: null,
      title: "页面",
      content: "",
      sort_order: 0,
      version: 3,
      created_at: "2026-10-21T00:00:00Z",
      updated_at: "2026-10-21T00:00:00Z",
    });
    const { result } = renderHook(() => useRestoreProjectDocVersion(), {
      wrapper: makeWrapper(),
    });
    await act(async () => {
      await result.current.mutateAsync({ version_id: "v1", base_version: 2 });
    });
    expect(mockCall).toHaveBeenCalledWith("project_doc_version_restore", {
      versionId: "v1",
      baseVersion: 2,
    });
  });
});
