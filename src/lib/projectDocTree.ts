/**
 * 项目文档树工具（v2.29.0）
 *
 * 后端 `project_doc_list` 返回扁平列表（含 parent_id + sort_order），
 * 前端据此构建目录树；同级按 sort_order → created_at 排序。
 */

import type { ProjectDocSummary } from "@/types/projectDoc";

export interface DocTreeNode {
  doc: ProjectDocSummary;
  children: DocTreeNode[];
}

/** 同级排序比较器 */
export function compareDocSiblings(a: ProjectDocSummary, b: ProjectDocSummary): number {
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return a.created_at.localeCompare(b.created_at);
}

/**
 * 构建层级目录树。
 *
 * - 孤儿节点（parent_id 指向不存在的页面）提升为根节点，避免整页消失
 * - 意外环（a→b→a）在递归时跳过已访问节点，避免栈溢出
 */
export function buildDocTree(docs: ProjectDocSummary[]): DocTreeNode[] {
  const ids = new Set(docs.map((d) => d.id));
  const grouped = new Map<string | null, ProjectDocSummary[]>();
  for (const doc of docs) {
    const parent = doc.parent_id && ids.has(doc.parent_id) ? doc.parent_id : null;
    const bucket = grouped.get(parent);
    if (bucket) bucket.push(doc);
    else grouped.set(parent, [doc]);
  }
  for (const bucket of grouped.values()) bucket.sort(compareDocSiblings);

  const visited = new Set<string>();
  const build = (parentId: string | null): DocTreeNode[] =>
    (grouped.get(parentId) ?? [])
      .filter((doc) => !visited.has(doc.id))
      .map((doc) => {
        visited.add(doc.id);
        return { doc, children: build(doc.id) };
      });

  return build(null);
}

/** 取某父页面下按顺序排列的直接子页面 ID */
export function siblingIds(docs: ProjectDocSummary[], parentId: string | null): string[] {
  return docs
    .filter((d) => (d.parent_id ?? null) === parentId)
    .sort(compareDocSiblings)
    .map((d) => d.id);
}

/**
 * 计算同级上移 / 下移后的完整顺序。
 *
 * @param ids 当前同级顺序
 * @param id 要移动的页面
 * @param direction -1 = 上移，1 = 下移
 * @returns 新顺序；无法移动时返回 null
 */
export function moveSiblingOrder(
  ids: string[],
  id: string,
  direction: -1 | 1,
): string[] | null {
  const index = ids.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) return null;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** 收集某页面的全部后代 ID（删除提示 / 统计用） */
export function descendantIds(docs: ProjectDocSummary[], id: string): string[] {
  const result: string[] = [];
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const doc of docs) {
      if (doc.parent_id === current && !result.includes(doc.id)) {
        result.push(doc.id);
        stack.push(doc.id);
      }
    }
  }
  return result;
}
