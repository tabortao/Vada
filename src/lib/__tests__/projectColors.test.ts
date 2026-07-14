/**
 * projectColors 工具函数测试
 *
 * 覆盖：
 * - DEFAULT_PROJECT_COLOR / INBOX_COLOR 常量
 * - resolveProjectColor：有效 hex / 无效字符串 / null / undefined
 * - colorFromProjectId：空 / 稳定哈希
 * - getProjectDisplayColor：项目 color 优先，否则按 id 哈希
 * - getTaskDisplayColor：project_id 优先 → INBOX_COLOR 兜底 → undefined（v2.6.17 新增）
 */
import { describe, it, expect } from "vitest";
import {
  DEFAULT_PROJECT_COLOR,
  INBOX_COLOR,
  PROJECT_COLOR_PALETTE,
  colorFromProjectId,
  getProjectDisplayColor,
  getTaskDisplayColor,
  resolveProjectColor,
} from "../projectColors";

describe("常量", () => {
  it("DEFAULT_PROJECT_COLOR = #94A3B8（灰）", () => {
    expect(DEFAULT_PROJECT_COLOR).toBe("#94A3B8");
  });

  it("INBOX_COLOR = rgb(244, 238, 225)（米白色，v2.6.17 新增）", () => {
    expect(INBOX_COLOR).toBe("rgb(244, 238, 225)");
  });

  it("PROJECT_COLOR_PALETTE 共 10 色", () => {
    expect(PROJECT_COLOR_PALETTE).toHaveLength(10);
    expect(PROJECT_COLOR_PALETTE[0]).toBe("#5B5BD6");
  });
});

describe("resolveProjectColor", () => {
  it("null → DEFAULT", () => {
    expect(resolveProjectColor(null)).toBe(DEFAULT_PROJECT_COLOR);
  });
  it("undefined → DEFAULT", () => {
    expect(resolveProjectColor(undefined)).toBe(DEFAULT_PROJECT_COLOR);
  });
  it("空字符串 → DEFAULT", () => {
    expect(resolveProjectColor("")).toBe(DEFAULT_PROJECT_COLOR);
  });
  it("有效 hex (7 位) → 原样返回", () => {
    expect(resolveProjectColor("#5B5BD6")).toBe("#5B5BD6");
  });
  it("有效 hex (4 位短格式) → 原样返回", () => {
    expect(resolveProjectColor("#FFF")).toBe("#FFF");
  });
  it("无效字符串（非 # 开头）→ DEFAULT", () => {
    expect(resolveProjectColor("red")).toBe(DEFAULT_PROJECT_COLOR);
  });
  it("长度不对的 hex → DEFAULT", () => {
    expect(resolveProjectColor("#12345")).toBe(DEFAULT_PROJECT_COLOR);
  });
});

describe("colorFromProjectId", () => {
  it("null → DEFAULT", () => {
    expect(colorFromProjectId(null)).toBe(DEFAULT_PROJECT_COLOR);
  });
  it("undefined → DEFAULT", () => {
    expect(colorFromProjectId(undefined)).toBe(DEFAULT_PROJECT_COLOR);
  });
  it("同 id → 同色（稳定哈希）", () => {
    const a = colorFromProjectId("project-abc");
    const b = colorFromProjectId("project-abc");
    expect(a).toBe(b);
  });
  it("不同 id → 大概率不同色", () => {
    const a = colorFromProjectId("project-a");
    const b = colorFromProjectId("project-z");
    // 哈希可能碰撞但概率低；这里只断言两者都是合法调色板色
    expect(PROJECT_COLOR_PALETTE).toContain(a);
    expect(PROJECT_COLOR_PALETTE).toContain(b);
  });
});

describe("getProjectDisplayColor", () => {
  it("null → DEFAULT", () => {
    expect(getProjectDisplayColor(null)).toBe(DEFAULT_PROJECT_COLOR);
  });
  it("undefined → DEFAULT", () => {
    expect(getProjectDisplayColor(undefined)).toBe(DEFAULT_PROJECT_COLOR);
  });
  it("项目有 color → 用 color", () => {
    expect(getProjectDisplayColor({ id: "p1", color: "#5B5BD6" })).toBe("#5B5BD6");
  });
  it("项目 color 为 null → 用 id 哈希选调色板色", () => {
    const c = getProjectDisplayColor({ id: "p1", color: null });
    expect(PROJECT_COLOR_PALETTE).toContain(c);
  });
  it("项目无 color 字段 → 用 id 哈希选调色板色", () => {
    const c = getProjectDisplayColor({ id: "p1" });
    expect(PROJECT_COLOR_PALETTE).toContain(c);
  });
});

describe("getTaskDisplayColor (v2.6.17 新增)", () => {
  it("project_id 存在 + 映射中有色 → 用项目色", () => {
    const map = new Map([["p1", "#5B5BD6"]]);
    expect(
      getTaskDisplayColor({ project_id: "p1", inbox: false }, map)
    ).toBe("#5B5BD6");
  });

  it("project_id 存在 + 映射中无色 + inbox=true → INBOX_COLOR（v2.6.17）", () => {
    const map = new Map<string, string>();
    expect(
      getTaskDisplayColor({ project_id: "p1", inbox: true }, map)
    ).toBe(INBOX_COLOR);
  });

  it("project_id=null + inbox=true → INBOX_COLOR（v2.6.17 用户需求）", () => {
    const map = new Map<string, string>();
    expect(
      getTaskDisplayColor({ project_id: null, inbox: true }, map)
    ).toBe(INBOX_COLOR);
  });

  it("project_id=null + inbox=false → undefined（用 var(--muted)）", () => {
    const map = new Map<string, string>();
    expect(
      getTaskDisplayColor({ project_id: null, inbox: false }, map)
    ).toBeUndefined();
  });

  it("project_id 存在 + 映射中无色 + inbox=false → undefined", () => {
    const map = new Map<string, string>();
    expect(
      getTaskDisplayColor({ project_id: "p1", inbox: false }, map)
    ).toBeUndefined();
  });
});
