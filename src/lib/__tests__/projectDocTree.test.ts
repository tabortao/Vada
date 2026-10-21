/** 项目文档树工具测试（v2.29.0） */

import { describe, it, expect } from "vitest";
import {
  buildDocTree,
  descendantIds,
  moveSiblingOrder,
  siblingIds,
} from "../projectDocTree";
import type { ProjectDocSummary } from "@/types/projectDoc";

function doc(
  id: string,
  parent_id: string | null,
  sort_order: number,
  created_at = `2026-10-01T00:00:0${sort_order}Z`,
): ProjectDocSummary {
  return {
    id,
    project_id: "p1",
    parent_id,
    title: id,
    sort_order,
    version: 1,
    created_at,
    updated_at: created_at,
  };
}

describe("buildDocTree", () => {
  it("按 parent_id 构建层级并按 sort_order 排序", () => {
    const tree = buildDocTree([
      doc("b", null, 1),
      doc("a1", "a", 1),
      doc("a", null, 0),
      doc("a0", "a", 0),
    ]);
    expect(tree.map((n) => n.doc.id)).toEqual(["a", "b"]);
    expect(tree[0].children.map((n) => n.doc.id)).toEqual(["a0", "a1"]);
    expect(tree[1].children).toEqual([]);
  });

  it("孤儿节点提升为根节点", () => {
    const tree = buildDocTree([doc("orphan", "missing", 0), doc("root", null, 1)]);
    expect(tree.map((n) => n.doc.id)).toEqual(["orphan", "root"]);
  });

  it("异常环不会导致无限递归", () => {
    const a = doc("a", "b", 0);
    const b = doc("b", "a", 1);
    const tree = buildDocTree([a, b]);
    // 两个节点都无法作为根节点挂载时不会崩溃；能构建多少算多少
    expect(Array.isArray(tree)).toBe(true);
  });
});

describe("siblingIds / moveSiblingOrder", () => {
  const docs = [doc("a", null, 0), doc("b", null, 1), doc("c", null, 2), doc("a1", "a", 0)];

  it("只取同父级页面", () => {
    expect(siblingIds(docs, null)).toEqual(["a", "b", "c"]);
    expect(siblingIds(docs, "a")).toEqual(["a1"]);
  });

  it("上移 / 下移交换相邻项", () => {
    expect(moveSiblingOrder(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveSiblingOrder(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
  });

  it("首项上移 / 末项下移返回 null", () => {
    expect(moveSiblingOrder(["a", "b", "c"], "a", -1)).toBeNull();
    expect(moveSiblingOrder(["a", "b", "c"], "c", 1)).toBeNull();
    expect(moveSiblingOrder(["a", "b", "c"], "missing", 1)).toBeNull();
  });
});

describe("descendantIds", () => {
  it("递归收集全部后代", () => {
    const docs = [
      doc("a", null, 0),
      doc("a1", "a", 0),
      doc("a1x", "a1", 0),
      doc("b", null, 1),
    ];
    expect(descendantIds(docs, "a").sort()).toEqual(["a1", "a1x"]);
    expect(descendantIds(docs, "b")).toEqual([]);
  });
});
