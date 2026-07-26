/**
 * tagReorder 纯函数测试（v2.20.0）
 *
 * 验证 `computeTagReorderItems` 的拖拽重排逻辑：
 * - 给定原索引、新索引、当前层级标签数组
 * - 返回 `TagReorderItem[]`（id + 新 sort_order 序列 0,1,2,...）
 *
 * 设计要点：
 * - 整体重排为 0,1,2,... 避免浮点累积
 * - 单项数组拖动 → 返回原项 sort_order=0（不变）
 * - 仅返回受影响的 items，调用方一次性传给 `tag_reorder` IPC
 */

import { describe, it, expect } from "vitest";
import { computeTagReorderItems } from "../tagReorder";

describe("computeTagReorderItems (v2.20.0)", () => {
  it("1. 把第 2 项拖到第 0 位 → 重新分配 sort_order 0,1,2", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    // oldIndex=1 (B), newIndex=0
    const result = computeTagReorderItems(1, 0, items);
    // 新顺序应为 [B, A, C] → sort_order: B=0, A=1, C=2
    expect(result).toEqual([
      { id: "B", sort_order: 0 },
      { id: "A", sort_order: 1 },
      { id: "C", sort_order: 2 },
    ]);
  });

  it("2. 把第 0 项拖到末尾 → 末项 sort_order=max，其余前移", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    // oldIndex=0 (A), newIndex=2
    const result = computeTagReorderItems(0, 2, items);
    // 新顺序应为 [B, C, A] → sort_order: B=0, C=1, A=2
    expect(result).toEqual([
      { id: "B", sort_order: 0 },
      { id: "C", sort_order: 1 },
      { id: "A", sort_order: 2 },
    ]);
  });

  it("3. 单项数组拖动 → 返回原项 sort_order=0（不变）", () => {
    const items = [{ id: "X" }];
    // oldIndex=0, newIndex=0（同一位置）
    const result = computeTagReorderItems(0, 0, items);
    expect(result).toEqual([{ id: "X", sort_order: 0 }]);
  });

  it("4. 相邻位置交换 → 两项 sort_order 互换", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }];
    // oldIndex=1 (B), newIndex=2 → 新顺序 [A, C, B, D]
    const result = computeTagReorderItems(1, 2, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "C", sort_order: 1 },
      { id: "B", sort_order: 2 },
      { id: "D", sort_order: 3 },
    ]);
  });

  it("5. oldIndex === newIndex → 返回所有项当前 sort_order（无变化）", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    const result = computeTagReorderItems(1, 1, items);
    // 同位置，sort_order 仍为 0,1,2
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "B", sort_order: 1 },
      { id: "C", sort_order: 2 },
    ]);
  });

  it("6. 边界：oldIndex 越界 → 返回原序列（容错）", () => {
    const items = [{ id: "A" }, { id: "B" }];
    // oldIndex=5 越界
    const result = computeTagReorderItems(5, 0, items);
    // 容错：返回原序列 0,1
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "B", sort_order: 1 },
    ]);
  });
});
