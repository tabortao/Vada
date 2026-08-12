/**
 * taskReorder 纯函数测试（v2.20.0）
 *
 * 验证 `computeTaskReorderItems` 的拖拽重排逻辑：
 * - 给定原索引、新索引、当前组任务数组
 * - 返回 `TaskReorderItem[]`（id + 新 sort_order 序列 0,1,2,...）
 *
 * 设计要点：
 * - 整体重排为 0,1,2,... 避免浮点累积（与 tagReorder 同模式 D-136）
 * - 单项数组拖动 → 返回原项 sort_order=0（不变）
 * - 索引越界 → 返回原序列（容错，避免崩溃）
 * - 同位置（oldIndex === newIndex）→ 返回原序列
 *
 * 调用方：`Tasks.tsx` 的 `useTaskDnd.handleDragEnd`
 */

import { describe, it, expect } from "vitest";
import { computeTaskReorderItems } from "../taskReorder";

describe("computeTaskReorderItems (v2.20.0)", () => {
  it("1. 把第 2 项拖到第 0 位 → 重新分配 sort_order 0,1,2", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    // oldIndex=1 (B), newIndex=0 → 新顺序 [B, A, C]
    const result = computeTaskReorderItems(1, 0, items);
    expect(result).toEqual([
      { id: "B", sort_order: 0 },
      { id: "A", sort_order: 1 },
      { id: "C", sort_order: 2 },
    ]);
  });

  it("2. 把第 0 项拖到末尾 → 末项 sort_order=max，其余前移", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    // oldIndex=0 (A), newIndex=2 → 新顺序 [B, C, A]
    const result = computeTaskReorderItems(0, 2, items);
    expect(result).toEqual([
      { id: "B", sort_order: 0 },
      { id: "C", sort_order: 1 },
      { id: "A", sort_order: 2 },
    ]);
  });

  it("3. 单项数组拖动 → 返回原项 sort_order=0（不变）", () => {
    const items = [{ id: "X" }];
    const result = computeTaskReorderItems(0, 0, items);
    expect(result).toEqual([{ id: "X", sort_order: 0 }]);
  });

  it("4. 相邻位置交换 → 两项 sort_order 互换", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }];
    // oldIndex=1 (B), newIndex=2 → 新顺序 [A, C, B, D]
    const result = computeTaskReorderItems(1, 2, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "C", sort_order: 1 },
      { id: "B", sort_order: 2 },
      { id: "D", sort_order: 3 },
    ]);
  });

  it("5. oldIndex === newIndex → 返回所有项当前 sort_order（无变化）", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    const result = computeTaskReorderItems(1, 1, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "B", sort_order: 1 },
      { id: "C", sort_order: 2 },
    ]);
  });

  it("6. 边界：oldIndex 越界 → 返回原序列（容错）", () => {
    const items = [{ id: "A" }, { id: "B" }];
    // oldIndex=5 越界
    const result = computeTaskReorderItems(5, 0, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "B", sort_order: 1 },
    ]);
  });

  it("7. 边界：newIndex 越界 → 返回原序列（容错）", () => {
    const items = [{ id: "A" }, { id: "B" }];
    // newIndex=99 越界
    const result = computeTaskReorderItems(0, 99, items);
    expect(result).toEqual([
      { id: "A", sort_order: 0 },
      { id: "B", sort_order: 1 },
    ]);
  });

  it("8. 边界：空数组 → 返回空数组", () => {
    const result = computeTaskReorderItems(0, 0, []);
    expect(result).toEqual([]);
  });

  it("9. 长数组中段拖动 → 整体重排为连续整数", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }, { id: "E" }];
    // oldIndex=3 (D), newIndex=1 → 新顺序 [A, D, B, C, E]
    const result = computeTaskReorderItems(3, 1, items);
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
    computeTaskReorderItems(0, 2, items);
    expect(items).toEqual(snapshot);
  });
});

/**
 * v2.28.5：desc 排序方向兼容性测试
 *
 * 背景：默认排序改为 manual + desc 后，新建任务 sort_order=max+1 排最前。
 * 但拖拽重排若仍按 asc 分配 sort_order（第 0 项=0），desc 渲染下第 0 项反而排到最后。
 * 修复：computeTaskReorderItems 接受 order 参数，desc 时反向分配（第 0 项=n-1）。
 *
 * 核心断言：拖拽后数组第 0 项的 sort_order 在 desc 模式下应为 n-1（最大），
 * 这样降序渲染时它仍排最前。
 */
describe("computeTaskReorderItems (v2.28.5 desc 方向兼容)", () => {
  it("11. desc 模式：把第 2 项拖到第 0 位 → 第 0 项 sort_order=n-1（最大）", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    const result = computeTaskReorderItems(1, 0, items, "desc");
    // 数组顺序：B, A, C（B 被拖到第 0 位）
    // desc 分配：B=2, A=1, C=0（第 0 项 B 拿最大 sort_order，降序渲染时排最前）
    expect(result).toEqual([
      { id: "B", sort_order: 2 },
      { id: "A", sort_order: 1 },
      { id: "C", sort_order: 0 },
    ]);
  });

  it("12. desc 模式：把第 0 项拖到末尾 → 末项 sort_order=0（最小）", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    const result = computeTaskReorderItems(0, 2, items, "desc");
    // 数组顺序：B, C, A（A 被拖到末尾）
    // desc 分配：B=2, C=1, A=0（末项 A 拿最小 sort_order，降序渲染时排最后）
    expect(result).toEqual([
      { id: "B", sort_order: 2 },
      { id: "C", sort_order: 1 },
      { id: "A", sort_order: 0 },
    ]);
  });

  it("13. desc 模式：相邻位置交换 → 两项 sort_order 按反向分配", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }];
    const result = computeTaskReorderItems(1, 2, items, "desc");
    // 数组顺序：A, C, B, D
    // desc 分配：A=3, C=2, B=1, D=0
    expect(result).toEqual([
      { id: "A", sort_order: 3 },
      { id: "C", sort_order: 2 },
      { id: "B", sort_order: 1 },
      { id: "D", sort_order: 0 },
    ]);
  });

  it("14. desc 模式：同位置 → 仍按 desc 反向分配 sort_order", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    const result = computeTaskReorderItems(1, 1, items, "desc");
    expect(result).toEqual([
      { id: "A", sort_order: 2 },
      { id: "B", sort_order: 1 },
      { id: "C", sort_order: 0 },
    ]);
  });

  it("15. desc 模式：单项数组 → sort_order=0", () => {
    const items = [{ id: "X" }];
    const result = computeTaskReorderItems(0, 0, items, "desc");
    expect(result).toEqual([{ id: "X", sort_order: 0 }]);
  });

  it("16. desc 模式：边界 oldIndex 越界 → 返回原序列（desc 反向分配）", () => {
    const items = [{ id: "A" }, { id: "B" }];
    const result = computeTaskReorderItems(5, 0, items, "desc");
    expect(result).toEqual([
      { id: "A", sort_order: 1 },
      { id: "B", sort_order: 0 },
    ]);
  });

  it("17. 默认 order 参数 = asc（向后兼容旧调用方）", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }];
    // 不传 order 参数 → 默认 asc → 第 0 项 sort_order=0
    const result = computeTaskReorderItems(1, 0, items);
    expect(result).toEqual([
      { id: "B", sort_order: 0 },
      { id: "A", sort_order: 1 },
      { id: "C", sort_order: 2 },
    ]);
  });

  it("18. desc 模式：拖拽后 sort_order 值唯一且连续（0 到 n-1）", () => {
    const items = [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "D" }, { id: "E" }];
    const result = computeTaskReorderItems(3, 1, items, "desc");
    const orders = result.map((r) => r.sort_order).sort((a, b) => a - b);
    expect(orders).toEqual([0, 1, 2, 3, 4]);
  });
});
