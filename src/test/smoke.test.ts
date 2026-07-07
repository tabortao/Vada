/**
 * Smoke 测试：验证测试基础设施是否正常工作
 * 此测试必须通过，否则后续所有测试都不可信
 */
import { describe, it, expect } from "vitest";

describe("smoke", () => {
  it("vitest is configured correctly", () => {
    expect(1 + 1).toBe(2);
  });

  it("supports @ alias", async () => {
    const mod = await import("@/lib/cn");
    expect(typeof mod.cn).toBe("function");
  });
});
