/**
 * v2.30.8：统一错误解析单测
 *
 * 重点覆盖：
 * - 结构化 `{ code: "conflict" }` 驱动文档保存冲突判定（不再匹配中文文案）
 * - 旧版裸字符串 / Error 实例的向后兼容
 * - HTTP 信封与未知值兜底
 */
import { describe, expect, it } from "vitest";
import {
  classifyDocSaveError,
  errorCode,
  errorMessage,
  isErrorCode,
  parseAppError,
  UNKNOWN_ERROR_CODE,
} from "../errors";

describe("parseAppError", () => {
  it("解析 v2.30.8 IPC 结构化错误", () => {
    const p = parseAppError({ code: "conflict", message: "版本冲突: 文档已被更新" });
    expect(p.code).toBe("conflict");
    expect(p.message).toBe("版本冲突: 文档已被更新");
  });

  it("解析 HTTP 信封 { error: { code, message } }", () => {
    const p = parseAppError({ error: { code: "not_found", message: "任务不存在" } });
    expect(p.code).toBe("not_found");
    expect(p.message).toBe("任务不存在");
  });

  it("保留 details 字段", () => {
    const p = parseAppError({ code: "invalid_argument", message: "参数错误", details: { field: "title" } });
    expect(p.details).toEqual({ field: "title" });
  });

  it("兼容标准 Error 实例", () => {
    const p = parseAppError(new Error("网络错误"));
    expect(p.code).toBe(UNKNOWN_ERROR_CODE);
    expect(p.message).toBe("网络错误");
  });

  it("兼容旧版裸字符串错误", () => {
    const p = parseAppError("版本冲突: 文档已被更新");
    expect(p.code).toBe(UNKNOWN_ERROR_CODE);
    expect(p.message).toBe("版本冲突: 文档已被更新");
  });

  it("未知值兜底不抛异常", () => {
    expect(() => parseAppError(undefined)).not.toThrow();
    expect(parseAppError(null).message).toBe("null");
  });
});

describe("errorMessage / errorCode / isErrorCode", () => {
  it("errorMessage 与旧写法等价（读取 message）", () => {
    expect(errorMessage({ code: "conflict", message: "版本冲突: x" })).toBe("版本冲突: x");
    expect(errorMessage("裸字符串")).toBe("裸字符串");
    expect(errorMessage(new Error("boo"))).toBe("boo");
  });

  it("isErrorCode 按 code 判断", () => {
    expect(errorCode({ code: "conflict", message: "x" })).toBe("conflict");
    expect(isErrorCode({ code: "conflict", message: "x" }, "conflict")).toBe(true);
    expect(isErrorCode({ code: "not_found", message: "x" }, "conflict")).toBe(false);
  });
});

describe("classifyDocSaveError（autosave 冲突判定）", () => {
  it("code=conflict 时进入冲突流程（即使文案被改写）", () => {
    expect(
      classifyDocSaveError({ code: "conflict", message: "保存失败：文档版本不一致" })
    ).toEqual({ status: "conflict", message: "保存失败：文档版本不一致" });
  });

  it("普通错误不进入冲突流程（即使文案含「版本冲突」字样）", () => {
    expect(
      classifyDocSaveError({ code: "internal", message: "版本冲突: 写入失败" })
    ).toEqual({ status: "error", message: "版本冲突: 写入失败" });
  });

  it("旧版裸字符串错误退化为普通错误", () => {
    expect(classifyDocSaveError("版本冲突: 文档已被更新")).toEqual({
      status: "error",
      message: "版本冲突: 文档已被更新",
    });
  });
});
