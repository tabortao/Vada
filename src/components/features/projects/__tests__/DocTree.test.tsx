/** 项目文档目录树测试（v2.29.0） */

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { DocTree } from "../DocTree";
import { buildDocTree } from "@/lib/projectDocTree";
import type { ProjectDocSummary } from "@/types/projectDoc";

function doc(
  id: string,
  parent_id: string | null,
  sort_order: number,
  title = id,
): ProjectDocSummary {
  return {
    id,
    project_id: "p1",
    parent_id,
    title,
    sort_order,
    version: 1,
    created_at: "2026-10-20T00:00:00Z",
    updated_at: "2026-10-20T00:00:00Z",
  };
}

const docs = [doc("b", null, 1), doc("a1", "a", 0), doc("a", null, 0)];

function renderTree(expanded: Set<string> = new Set(["a"])) {
  const handlers = {
    onToggle: vi.fn(),
    onSelect: vi.fn(),
    onAddChild: vi.fn(),
    onDelete: vi.fn(),
    onMove: vi.fn(),
  };
  render(
    <DocTree
      nodes={buildDocTree(docs)}
      docs={docs}
      activeId="a"
      expanded={expanded}
      {...handlers}
    />,
  );
  return handlers;
}

describe("DocTree", () => {
  it("按层级渲染并在展开时显示子页面", () => {
    renderTree();
    expect(screen.getByTestId("doc-tree-select-a")).toBeInTheDocument();
    expect(screen.getByTestId("doc-tree-select-b")).toBeInTheDocument();
    expect(screen.getByTestId("doc-tree-select-a1")).toBeInTheDocument();
  });

  it("折叠时隐藏子页面", () => {
    renderTree(new Set());
    expect(screen.queryByTestId("doc-tree-select-a1")).not.toBeInTheDocument();
  });

  it("点击页面 / 展开按钮触发回调", () => {
    const h = renderTree();
    fireEvent.click(screen.getByTestId("doc-tree-select-b"));
    expect(h.onSelect).toHaveBeenCalledWith("b");
    fireEvent.click(screen.getByTestId("doc-tree-toggle-a"));
    expect(h.onToggle).toHaveBeenCalledWith("a");
  });

  it("同级首项不能上移、末项不能下移", () => {
    renderTree();
    expect(screen.getByTestId("doc-tree-up-a")).toBeDisabled();
    expect(screen.getByTestId("doc-tree-down-a")).not.toBeDisabled();
    expect(screen.getByTestId("doc-tree-down-b")).toBeDisabled();
  });

  it("上移 / 下移、新建子页与删除触发对应回调", () => {
    const h = renderTree();
    fireEvent.click(screen.getByTestId("doc-tree-down-a"));
    expect(h.onMove).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), 1);
    fireEvent.click(screen.getByTestId("doc-tree-add-child-a"));
    expect(h.onAddChild).toHaveBeenCalledWith("a");
    fireEvent.click(screen.getByTestId("doc-tree-delete-b"));
    expect(h.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
  });
});
