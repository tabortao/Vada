/**
 * 项目文档空状态 → 新建第一个页面 → 编辑器出现（v2.29.1 回归）
 *
 * 背景：Tauri 多词参数必须用 camelCase。此前列表传 `project_id` 导致
 * `project_doc_list` 始终失败：新建能成功（参数是 input 对象），但界面
 * 保持空状态，用户反复点击会产生多个「未命名页面」。
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ProjectDoc, ProjectDocSummary } from "@/types/projectDoc";

const docs: ProjectDoc[] = [];
let seq = 0;

const mockCall = vi.fn(async (cmd: string, args?: Record<string, unknown>) => {
  switch (cmd) {
    case "task_status_list":
      return [];
    case "project_doc_list": {
      if (!args || !("projectId" in args)) throw new Error("缺少 projectId 参数");
      return docs.map<ProjectDocSummary>(({ content: _content, ...summary }) => summary);
    }
    case "project_doc_create": {
      const input = args?.input as {
        project_id: string;
        parent_id?: string | null;
        title?: string | null;
      };
      const now = new Date().toISOString();
      const doc: ProjectDoc = {
        id: `d${++seq}`,
        project_id: input.project_id,
        parent_id: input.parent_id ?? null,
        title: input.title?.trim() || "未命名页面",
        content: "",
        sort_order: docs.length,
        version: 1,
        created_at: now,
        updated_at: now,
      };
      docs.push(doc);
      return doc;
    }
    case "project_doc_get": {
      const doc = docs.find((d) => d.id === args?.id);
      if (!doc) throw new Error("页面不存在");
      return doc;
    }
    case "project_doc_tasks":
      return [];
    default:
      return undefined;
  }
});

vi.mock("@/lib/tauri", () => ({
  call: (cmd: string, args?: Record<string, unknown>) => mockCall(cmd, args),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

import { ProjectDocsPanel } from "@/components/features/projects/ProjectDocsPanel";

function Harness() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <ProjectDocsPanel
      projectId="p1"
      tasks={[]}
      selectedDocId={selected}
      onSelectDoc={setSelected}
      onOpenTask={() => {}}
    />
  );
}

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Harness />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  docs.length = 0;
  seq = 0;
  mockCall.mockClear();
  localStorage.clear();
});

describe("ProjectDocsPanel 新建第一个页面", () => {
  it("空状态文案只说明功能", async () => {
    renderPanel();
    expect(await screen.findByTestId("project-docs-empty")).toBeInTheDocument();
    expect(
      screen.getByText("支持 Markdown、层级目录、版本记录，并可与任务双向关联。"),
    ).toBeInTheDocument();
  });

  it("点击新建后出现编辑器，而不是停留在空状态", async () => {
    renderPanel();
    fireEvent.click(await screen.findByTestId("project-docs-create-first"));

    expect(await screen.findByTestId("doc-editor")).toBeInTheDocument();
    expect(screen.getByTestId("doc-title-input")).toHaveValue("未命名页面");
    expect(await screen.findByTestId("doc-tree-select-d1")).toBeInTheDocument();
    await waitFor(() => expect(docs).toHaveLength(1));
    expect(screen.queryByTestId("project-docs-empty")).not.toBeInTheDocument();
  });
});
