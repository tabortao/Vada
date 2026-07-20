/**
 * useApiTokens 纯函数单测（v2.9.0 / T-2013b）
 *
 * 覆盖 [useApiTokens.ts](file:///d:/Code/Rust/Vada/src/hooks/useApiTokens.ts) 中的 maskToken 工具函数：
 * 1. token 长度 > 12 → 返回 `前6••••••••后4` 形式
 * 2. token 长度 ≤ 12 → 返回同等数量 `•`
 * 3. 空 token → 返回空字符串
 * 4. 标准 vada_ + 32 字符 UUID（48 字符总）→ 验证掩码格式
 */
import { describe, it, expect } from "vitest";
import { maskToken } from "../useApiTokens";

describe("useApiTokens - maskToken", () => {
  it("1. token 长度 > 12 → 返回前6+8 圆点+后4", () => {
    const token = "vada_abcdefghijklmnopqrstuvwxyz123456";
    const masked = maskToken(token);
    expect(masked.length).toBe(6 + 8 + 4);
    expect(masked).toBe("vada_a••••••••3456");
    expect(masked).toContain("•");
  });

  it("2. token 长度 = 12（边界）→ 返回 12 个圆点", () => {
    // "vada_1234567" → v-a-d-a-_-1-2-3-4-5-6-7 = 12 字符
    const token = "vada_1234567";
    expect(token.length).toBe(12);
    const masked = maskToken(token);
    expect(masked).toBe("•".repeat(12));
  });

  it("3. token 长度 < 12 → 返回同等数量圆点", () => {
    const token = "short";
    const masked = maskToken(token);
    expect(masked).toBe("•••••");
  });

  it("4. 空 token → 返回空字符串", () => {
    expect(maskToken("")).toBe("");
  });

  it("5. 标准 vada_ + 32 字符（48 字符总）→ 验证完整掩码格式", () => {
    const token = "vada_" + "a".repeat(32) + "1234"; // 5 + 32 + 4 = 41 字符（> 12）
    const masked = maskToken(token);
    expect(masked.length).toBe(6 + 8 + 4); // 18 字符
    // 前 6 字符 = "vada_a"
    expect(masked.slice(0, 6)).toBe("vada_a");
    // 中间 8 个圆点
    expect(masked.slice(6, 14)).toBe("••••••••");
    // 后 4 字符 = "1234"
    expect(masked.slice(-4)).toBe("1234");
  });
});
