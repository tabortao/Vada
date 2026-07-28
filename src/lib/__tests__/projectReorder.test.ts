/**
 * projectReorder 纯函数测试（v2.25.0）
 *
 * 验证 `computeProjectReorderItems` 的拖拽重排逻辑：
 * - 给定原索引、新索引、当前项目数组
 * - 返回 `ProjectReorderItem[]`（id + 新 sort_order 序列 0,1,2,...）
 *
 * 设计要点：
 * - 整体重排为 0,1,2,... 避免浮点累积（与 taskReorder / tagReorder 同模式 D-136）
 * - 单项数组拖动 → 返回原项 sort_order=0（不变）
 * - 索引越界 → 返回原序列（容错，避免崩溃）
 * - 同位置（oldIndex === newIndex）→ 返回原序列
 *
 * 调用方：
 * - `ProjectsSecondaryPanel.tsx`（侧边栏）的 `handleDragEnd`
 * - `Projects.tsx`（项目页卡片）的 `handleDragEnd`
 */

import { describe, it, expect } from "vitest";
import { computeProjectReorderItems } from "../projectReorder";

describe("computeProjectReorderItems (v2.25.0)", () => {
  it("1. 把第 2 项拖到第 0 位 → 重新分配 sort_order 0,1,2", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    // oldIndex=1 (B), newIndex=0 → 新顺序 [B, A, C]
    const result = computeProjectReorderItems(1, 0, items);
    expect(result).toEqual([
      { id: "B", sort_order: 0 },
      { id: "A", sort_order: 1 },
      { id: "C", sort_order: 2 },
    ]);
  });

  it("2. 把第 0 项拖到末尾 → 末项 sort_order=max，其余前移", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    // oldIndex=0 (A), newIndex=2 → 新顺序 [B, C, A]
    const result = computeProjectReorderItems(0, 2, items);
    expect(result).toEqual([
      { id: "B", sort_order: 0 },
      { id: "C", sort_order: 1 },
      { id: "A", sort_order: 2 },
    ]);
  });

  it("3. 单项数组拖动 → 返回原项 sort_order=0（不变）", () => {
    const items = [{ id: "X" }];
    const result = computeProjectReorderItems(0, 0, items);
    expect(result).toEqual([{ id: "X", sort_order: 0 }]);
  });

  it("4. 相邻位置交换 → 两项 sort_order 互换", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }];
    // oldIndex=1 (B), newIndex=2 → 新顺序 [A, C, B, D]
    const result = computeProjectReorderItems(1, 2, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "C", sort_order: 1 },
      { id: "B", sort_order: 2 },
      { id: "D", sort_order: 3 },
    ]);
  });

  it("5. oldIndex === newIndex → 返回所有项当前 sort_order（无变化）", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    const result = computeProjectReorderItems(1, 1, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "B", sort_order: 1 },
      { id: "C", sort_order: 2 },
    ]);
  });

  it("6. 边界：oldIndex 越界 → 返回原序列（容错）", () => {
    const items = [{ id: "A" }, { id: "B" }];
    // oldIndex=5 越界
    const result = computeProjectReorderItems(5, 0, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "B", sort_order: 1 },
    ]);
  });

  it("7. 边界：newIndex 越界 → 返回原序列（容错）", () => {
    const items = [{ id: "A" }, { id: "B" }];
    // newIndex=99 越界
    const result = computeProjectReorderItems(0, 99, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "B", sort_order: 1 },
    ]);
  });

  it("8. 边界：空数组 → 返回空数组", () => {
    const result = computeProjectReorderItems(0, 0, []);
    expect(result).toEqual([]);
  });

  it("9. 长数组中段拖动 → 整体重排为连续整数", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }, { id: "E" }];
    // oldIndex=3 (D), newIndex=1 → 新顺序 [A, D, B, C, E]
    const result = computeProjectReorderItems(3, 1, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "D", sort_order: 1 },
      { id: "B", sort_order: 2 },
      { id: "C", sort_order: 3 },
      { id: "E", sort_order: 4 },
    ]);
    // 验证 sort_order 是连续整数（无空洞）
    const orders = result.map((r) => r.sort_order);
    expect(orders).toEqual([0, 1, 2, 3, 4]);
  });

  it("10. 不修改入参数组（纯函数）", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    const snapshot = items.map((i) => ({ ...i }));
    computeProjectReorderItems(0, 2, items);
    expect(items).toEqual(snapshot);
  });

  it("11. 接受完整 Project 类型的入参（仅用 id 字段）", () => {
    // 模拟 Projects.tsx / ProjectsSecondaryPanel.tsx 传入完整 Project 对象的场景
    const items = [
      { id: "p1", name: "项目A" },
      { id: "p2", name: "项目B" },
    ];
    const result = computeProjectReorderItems(0, 1, items);
    expect(result).toEqual([
      { id: "p2", sort_order: 0 },
      { id: "p1", sort_order: 1 },
    ]);
  });
});
