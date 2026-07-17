/**
 * 标签工具函数单测（v2.6.23 T-1076）
 *
 * 覆盖：
 * - `buildTagTree`：扁平 → 树形；children 排序；空 children
 * - `isValidTagName` / `tagNameError`：禁用字符 + 长度
 * - `lightenColor`：hex → rgba；rgb 透传
 * - `parseHashInput`：#xxx / #xxx title / plain title
 * - `detectTagTrigger`：行尾 # 触发检测
 */

import { describe, it, expect } from "vitest";
import {
  buildTagTree,
  isValidTagName,
  tagNameError,
  lightenColor,
  parseHashInput,
  detectTagTrigger,
  COLOR_PALETTE_GROUPS,
} from "../tags";
import type { Tag } from "@/types/tag";

const sample = (over: Partial<Tag> = {}): Tag => ({
  id: "id",
  name: "name",
  color: "#5B5BD6",
  scope: "task",
  created_at: "2026-07-16T00:00:00.000Z",
  sort_order: 0,
  pinned: 0,
  ...over,
});

describe("buildTagTree", () => {
  it("扁平 → 树形：一级 + 二级", () => {
    const list: Tag[] = [
      sample({ id: "r1", name: "Work" }),
      sample({ id: "c1", name: "编程", parent_id: "r1", sort_order: 2 }),
      sample({ id: "c2", name: "设计", parent_id: "r1", sort_order: 1 }),
      sample({ id: "r2", name: "Life" }),
    ];
    const tree = buildTagTree(list);
    expect(tree).toHaveLength(2);
    expect(tree[0].name).toBe("Work");
    expect(tree[0].children).toHaveLength(2);
    // children 按 sort_order 升序：设计在前
    expect(tree[0].children[0].name).toBe("设计");
    expect(tree[0].children[1].name).toBe("编程");
    expect(tree[1].children).toHaveLength(0);
  });

  it("空列表 → 空树", () => {
    expect(buildTagTree([])).toEqual([]);
  });

  it("仅二级 → 没有 root", () => {
    const list: Tag[] = [
      sample({ id: "r1", name: "Root" }),
      sample({ id: "c1", parent_id: "r1" }),
    ];
    const tree = buildTagTree(list.filter((t) => t.parent_id));
    expect(tree).toHaveLength(0);
  });
});

describe("isValidTagName / tagNameError", () => {
  it("正常名字通过", () => {
    expect(isValidTagName("Work")).toBe(true);
    expect(isValidTagName("编程任务")).toBe(true);
    expect(isValidTagName("a-b_c.1")).toBe(true);
  });

  it("空字符串不通过", () => {
    expect(isValidTagName("")).toBe(false);
    expect(tagNameError("")).toBe("标签名不能为空");
  });

  it("超长不通过", () => {
    expect(isValidTagName("a".repeat(33))).toBe(false);
    expect(tagNameError("a".repeat(33))).toMatch(/长度/);
  });

  it.each([
    ["\\"],
    ["/"],
    ['"'],
    ["#"],
    [":"],
    ["*"],
    ["?"],
    [">"],
    ["<"],
    ["|"],
    [" "],
  ])("禁用字符 %s 不通过", (ch) => {
    expect(isValidTagName(`bad${ch}name`)).toBe(false);
    expect(tagNameError(`bad${ch}name`)).toContain(`'${ch}'`);
  });
});

describe("lightenColor", () => {
  it("hex 颜色按 alpha 透明化", () => {
    expect(lightenColor("#FF0000", 0.5)).toBe("rgba(255, 0, 0, 0.5)");
    expect(lightenColor("#00FF00", 0.18)).toBe("rgba(0, 255, 0, 0.18)");
  });
  it("rgb 透传", () => {
    expect(lightenColor("rgb(244, 238, 225)", 0.5)).toBe("rgb(244, 238, 225)");
  });
  it("alpha 默认 0.18", () => {
    expect(lightenColor("#5B5BD6")).toBe("rgba(91, 91, 214, 0.18)");
  });
});

describe("parseHashInput", () => {
  it("#xxx + 空格 + title", () => {
    expect(parseHashInput("#Code 编程任务")).toEqual({
      tag: "Code",
      title: "编程任务",
    });
  });

  it("仅 #xxx（无 title）→ tag + null title", () => {
    expect(parseHashInput("#编程")).toEqual({ tag: "编程", title: null });
  });

  it("无 # → 普通 title", () => {
    expect(parseHashInput("写周报")).toEqual({ tag: null, title: "写周报" });
  });

  it("空字符串 → null", () => {
    expect(parseHashInput("")).toEqual({ tag: null, title: null });
  });

  it("带前导空格", () => {
    expect(parseHashInput("  #Work design doc")).toEqual({
      tag: "Work",
      title: "design doc",
    });
  });
});

describe("detectTagTrigger", () => {
  it("行尾 # → 空字符串", () => {
    expect(detectTagTrigger("#")).toBe("");
  });

  it("行尾 #xxx", () => {
    expect(detectTagTrigger("hello #Code")).toBe("Code");
  });

  it("中段 #xxx → null", () => {
    expect(detectTagTrigger("hello #Code 写文档")).toBeNull();
  });

  it("无 # → null", () => {
    expect(detectTagTrigger("普通任务")).toBeNull();
  });
});

describe("COLOR_PALETTE_GROUPS", () => {
  it("5 个色系", () => {
    expect(Object.keys(COLOR_PALETTE_GROUPS)).toHaveLength(5);
  });
  it("每个色系 8 色", () => {
    for (const key of Object.keys(COLOR_PALETTE_GROUPS)) {
      expect(COLOR_PALETTE_GROUPS[key]).toHaveLength(8);
    }
  });
});
